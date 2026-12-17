// level1-session (JWT required): POST /start | /open | /decide | /finish | /world | /legacy-result (legacy-result removed in C5).
// Runs with the service role: players cannot write sessions, decisions or results (migration 0009). Logic: handlers.ts.
import { createClient } from "jsr:@supabase/supabase-js@2";
import packs from "../_shared/level1-packs.json" with { type: "json" };
import { loadWorldInput } from "../_shared/worldInput.ts";
import {
  decide, finish, HttpError, legacyResult, open, start, world,
  type DecisionRow, type Level1RolePack, type SessionRow, type SessionStore,
} from "./handlers.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ms = (t: string | null) => (t ? Date.parse(t) : null);
const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString());
const fail = (error: { message: string } | null) => { if (error) throw new Error(error.message); };

type SessionDb = { id: string; user_id: string; role_key: string; pack: unknown; key_map: unknown; started_at: string; finished_at: string | null; score: number | null; band: string | null };
type DecisionDb = { session_id: string; event_id: string; attack_id: string; beat: number; choice_key: string | null; grade: string | null; tells: number; opened_at: string | null; decided_at: string | null };

const toSession = (r: SessionDb): SessionRow => ({
  id: r.id, userId: r.user_id, roleKey: r.role_key as SessionRow["roleKey"], pack: r.pack as SessionRow["pack"], keyMap: r.key_map as SessionRow["keyMap"],
  startedAt: Date.parse(r.started_at), finishedAt: ms(r.finished_at), score: r.score, band: r.band as SessionRow["band"],
});
const toDecision = (r: DecisionDb): DecisionRow => ({
  sessionId: r.session_id, eventId: r.event_id, attackId: r.attack_id, beat: r.beat, choiceKey: r.choice_key,
  grade: r.grade as DecisionRow["grade"], tells: r.tells, openedAt: ms(r.opened_at), decidedAt: ms(r.decided_at),
});
const fromDecision = (d: DecisionRow): DecisionDb => ({
  session_id: d.sessionId, event_id: d.eventId, attack_id: d.attackId, beat: d.beat, choice_key: d.choiceKey,
  grade: d.grade, tells: d.tells, opened_at: iso(d.openedAt), decided_at: iso(d.decidedAt),
});

const roles = (packs as { roles: Record<string, Level1RolePack> }).roles;

const store: SessionStore = {
  now: () => Date.now(),
  randomId: () => crypto.randomUUID().replace(/-/g, "").slice(0, 12),
  async profile(userId) {
    const { data, error } = await admin.from("profiles").select("job_role").eq("id", userId).maybeSingle();
    fail(error);
    return data ? { jobRole: data.job_role } : null;
  },
  async rolePack(role) { return roles[role] ?? null; },
  worldInput: (userId) => loadWorldInput(admin, userId),
  async answerKeys(ids) {
    const { data, error } = await admin.from("attack_answer_keys").select("attack_id, beat, choice_key, grade").in("attack_id", ids);
    fail(error);
    return (data ?? []).map((k) => ({ attackId: k.attack_id, beat: k.beat, choiceKey: k.choice_key, grade: k.grade }));
  },
  async openSession(userId) {
    const { data, error } = await admin.from("level1_sessions").select("*").eq("user_id", userId).is("finished_at", null).maybeSingle();
    fail(error);
    return data ? toSession(data) : null;
  },
  async createSession(row) {
    const { data, error } = await admin.from("level1_sessions").insert({
      user_id: row.userId, role_key: row.roleKey, pack: row.pack, key_map: row.keyMap, started_at: iso(row.startedAt),
    }).select("*").single();
    if (error?.code === "23505") {
      const open = await store.openSession(row.userId);
      if (open) return open;
    }
    fail(error);
    return toSession(data!);
  },
  async session(id) {
    if (!UUID.test(id)) return null;
    const { data, error } = await admin.from("level1_sessions").select("*").eq("id", id).maybeSingle();
    fail(error);
    return data ? toSession(data) : null;
  },
  async decisions(sessionId) {
    const { data, error } = await admin.from("level1_decisions").select("*").eq("session_id", sessionId);
    fail(error);
    return (data ?? []).map(toDecision);
  },
  async insertDecision(row) {
    const { error } = await admin.from("level1_decisions").insert(fromDecision(row));
    if (error?.code === "23505") return false;
    fail(error);
    return true;
  },
  async updateDecision(row, expectedBeat) {
    const { data, error } = await admin.from("level1_decisions").update(fromDecision(row))
      .eq("session_id", row.sessionId).eq("event_id", row.eventId).eq("beat", expectedBeat).is("grade", null).select("event_id");
    fail(error);
    return (data ?? []).length === 1;
  },
  async recordResult(w) {
    const { data, error } = await admin.rpc("level1_record_result", {
      p_user: w.userId, p_session: w.sessionId, p_score: w.score, p_band: w.band, p_details: w.details,
      p_modules: w.modules, p_badges: [], p_unlock: true,
    });
    fail(error);
    return data === true;
  },
  async seedSkills(userId, rows) {
    if (rows.length === 0) return;
    const { error } = await admin.from("skill_state").upsert(
      rows.map((r) => ({ user_id: userId, family: r.family, difficulty: r.difficulty, streak: 0, version: 1 })),
      { onConflict: "user_id,family", ignoreDuplicates: true },
    );
    fail(error);
  },
  async recordLegacy(w) {
    const { error } = await admin.rpc("level1_record_result", {
      p_user: w.userId, p_session: null, p_score: w.score, p_band: null, p_details: w.details,
      p_modules: w.modules, p_badges: w.badges, p_unlock: w.unlockLevel2,
    });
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

const routes = { start, open, decide, finish, world, "legacy-result": legacyResult } as const;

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
    console.error("[level1-session]", e);
    return json(500, { error: "server_error" });
  }
});
