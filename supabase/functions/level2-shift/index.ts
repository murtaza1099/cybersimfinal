// level2-shift (JWT required): POST /start | /result | /session-end (docs/contracts/level2-shift.md, S3).
// Runs with the service role: players cannot write shifts, results or the staircase (migrations 0006, 0010).
// Replaces the interim level2-roster function (Task A4). Logic: handlers.ts.
import { createClient } from "jsr:@supabase/supabase-js@2";
import packs from "../_shared/level2-packs.json" with { type: "json" };
import { loadWorldInput } from "../_shared/worldInput.ts";
import type { Band } from "../_shared/scoring.ts";
import {
  HttpError, result, sessionEnd, start,
  type Level2RolePack, type ResultRow, type ShiftRow, type ShiftStore,
} from "./handlers.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BANDS = new Set(["Beginner", "Developing", "Proficient", "Advanced"]);
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message); };
const roles = (packs as unknown as { roles: Record<string, Level2RolePack> }).roles;

type ShiftDb = { id: string; user_id: string; shift_date: string; day_index: number; role_key: string; pack: unknown; key_map: unknown };
type ResultDb = {
  client_attempt_id: string; session_id: string; save_key: string; role_key: string; scenario_id: string; family_id: string | null;
  is_attack: boolean; grade: string; correct: boolean; payload: unknown; shift_id: string; attack_id: string; beat: number; choice_key: string;
};

const toShift = (r: ShiftDb): ShiftRow => ({
  id: r.id, userId: r.user_id, shiftDate: r.shift_date, dayIndex: r.day_index, roleKey: r.role_key as ShiftRow["roleKey"],
  pack: r.pack as ShiftRow["pack"], keyMap: r.key_map as ShiftRow["keyMap"],
});
const toResult = (r: ResultDb): ResultRow => ({
  clientAttemptId: r.client_attempt_id, shiftId: r.shift_id, sessionId: r.session_id, saveKey: r.save_key, roleKey: r.role_key,
  scenarioId: r.scenario_id, attackId: r.attack_id, familyId: r.family_id ?? "", isAttack: r.is_attack, beat: r.beat,
  choiceKey: r.choice_key, grade: r.grade as ResultRow["grade"], correct: r.correct, payload: (r.payload ?? {}) as Record<string, unknown>,
});

const store: ShiftStore = {
  now: () => Date.now(),
  rng: () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296,
  randomId: () => crypto.randomUUID(),
  async profile(userId) {
    const { data, error } = await admin.from("profiles").select("job_role, level, email").eq("id", userId).maybeSingle();
    fail(error);
    return data ? { jobRole: data.job_role, level: data.level ?? 1, email: data.email ?? "" } : null;
  },
  async rolePack(role) { return roles[role] ?? null; },
  worldInput: (userId) => loadWorldInput(admin, userId),
  async level1(userId) {
    // Latest server-graded (v2) Level 1 result: band + per-attack outcome. v1 results carry neither.
    const { data, error } = await admin.from("level1_results").select("details").eq("user_id", userId)
      .eq("details->>version", "2").order("completed_at", { ascending: false }).limit(1).maybeSingle();
    fail(error);
    const d = data?.details as { band?: string; events?: { attackId?: string; correct?: boolean }[] } | undefined;
    if (!d) return null;
    return {
      band: d.band && BANDS.has(d.band) ? d.band as Band : null,
      events: (d.events ?? []).filter((e) => typeof e.attackId === "string").map((e) => ({ attackId: e.attackId!, correct: e.correct === true })),
    };
  },
  async shifts(userId) {
    const { data, error } = await admin.from("level2_shifts").select("id, shift_date, day_index, key_map").eq("user_id", userId);
    fail(error);
    return (data ?? []).map((r) => ({
      id: r.id, shiftDate: r.shift_date, dayIndex: r.day_index,
      attackIds: Object.values((r.key_map ?? {}) as Record<string, { attackId: string }>).map((k) => k.attackId),
    }));
  },
  async shiftOn(userId, date) {
    const { data, error } = await admin.from("level2_shifts").select("*").eq("user_id", userId).eq("shift_date", date).maybeSingle();
    fail(error);
    return data ? toShift(data) : null;
  },
  async createShift(row) {
    const { data, error } = await admin.from("level2_shifts").insert({
      id: row.id, user_id: row.userId, shift_date: row.shiftDate, day_index: row.dayIndex, role_key: row.roleKey,
      pack: row.pack, key_map: row.keyMap,
    }).select("*").single();
    if (error?.code === "23505") {
      const existing = await store.shiftOn(row.userId, row.shiftDate);
      if (existing) return existing;
    }
    fail(error);
    return toShift(data!);
  },
  async shift(id) {
    if (!UUID.test(id)) return null;
    const { data, error } = await admin.from("level2_shifts").select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? toShift(data) : null;
  },
  async userResults(userId) {
    const { data, error } = await admin.from("level2_results").select("*, level2_shifts!inner(shift_date)").eq("user_id", userId).not("shift_id", "is", null);
    fail(error);
    return (data ?? []).map((r) => ({ ...toResult(r as ResultDb), shiftDate: (r as { level2_shifts: { shift_date: string } }).level2_shifts.shift_date }));
  },
  async shiftResults(shiftId) {
    const { data, error } = await admin.from("level2_results").select("*").eq("shift_id", shiftId).order("completed_at");
    fail(error);
    return (data ?? []).map((r) => toResult(r as ResultDb));
  },
  async skills(userId) {
    const { data, error } = await admin.from("skill_state").select("family, difficulty, streak, version").eq("user_id", userId);
    fail(error);
    return Object.fromEntries((data ?? []).map((s) => [s.family, { difficulty: s.difficulty, streak: s.streak, version: s.version }]));
  },
  async answerKeys(ids) {
    const { data, error } = await admin.from("attack_answer_keys").select("attack_id, beat, choice_key, grade").in("attack_id", ids);
    fail(error);
    return (data ?? []).map((k) => ({ attackId: k.attack_id, beat: k.beat, choiceKey: k.choice_key, grade: k.grade }));
  },
  async recordResult(userId, row, skill) {
    const { data, error } = await admin.rpc("level2_record_result", {
      p_user: userId, p_row: row, p_family: skill?.family ?? null, p_difficulty: skill?.next.difficulty ?? null,
      p_streak: skill?.next.streak ?? 0, p_expected: skill?.expectedVersion ?? 0,
    });
    fail(error);
    return data as "stored" | "duplicate" | "conflict";
  },
  async recordSessionEnd(row) {
    const { error } = await admin.from("level2_sessions").upsert({
      user_id: row.userId, session_end_id: row.sessionEndId, session_id: row.sessionId, save_key: row.saveKey, role_key: row.roleKey,
      reason: row.reason, played: row.played, safe: row.safe, duration_seconds: row.durationSeconds, payload: row.payload, shift_id: row.shiftId,
    }, { onConflict: "user_id,session_end_id", ignoreDuplicates: true });
    fail(error);
  },
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const routes = { start, result, "session-end": sessionEnd } as const;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  const name = new URL(req.url).pathname.split("/").pop() as keyof typeof routes;
  const route = routes[name];
  if (!route) return json(404, { error: "not_found" });
  try {
    const jwt = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    const { data } = jwt ? await admin.auth.getUser(jwt) : { data: { user: null } };
    if (!data.user) return json(401, { error: "unauthorized" });
    const body = await req.json().catch(() => null);
    return json(200, await route(store, data.user.id, body));
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code });
    console.error("[level2-shift]", e);
    return json(500, { error: "server_error" });
  }
});
