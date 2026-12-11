// level2-roster (JWT required): the signed-in player's org name, domain and real org people for the Level 2 pack.
// Employees cannot read organization_people or other profiles (RLS), so this runs with the service role and
// returns only what docs/contracts/level2-shift.md allows. Logic: handler.ts. Replaced by level2-shift in Task D3.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleRoster, type RosterDeps } from "./handler.ts";
import type { NamedSlot, WorldInput } from "../_shared/world.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/** Colleagues fetched per request; buildRoster keeps at most 9. */
const COLLEAGUE_FETCH = 200;

const deps: RosterDeps = {
  async userIdFrom(req) {
    const jwt = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!jwt) return null;
    const { data, error } = await admin.auth.getUser(jwt);
    return error ? null : data.user?.id ?? null;
  },

  async loadWorldInput(userId) {
    const { data: me, error: meErr } = await admin
      .from("profiles")
      .select("id, full_name, department, org_id, manager_id")
      .eq("id", userId)
      .maybeSingle();
    if (meErr) throw meErr;
    if (!me?.org_id) return null;

    const [org, people, manager, colleagues] = await Promise.all([
      admin.from("organizations").select("name, domain, office_city, time_zone, email_suite, chat_app").eq("id", me.org_id).single(),
      admin.from("organization_people").select("slot, profile_id, display_name, job_title, phone").eq("org_id", me.org_id),
      me.manager_id
        ? admin.from("profiles").select("id, full_name, job_title, email").eq("id", me.manager_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      admin.from("profiles").select("id, full_name, job_title").eq("org_id", me.org_id).neq("id", userId)
        .in("role", ["employee", "org_admin"]).order("full_name").order("id").limit(COLLEAGUE_FETCH),
    ]);
    for (const r of [org, people, manager, colleagues]) if (r.error) throw r.error;

    const input: WorldInput = {
      org: {
        name: org.data!.name,
        domain: org.data!.domain,
        officeCity: org.data!.office_city,
        timeZone: org.data!.time_zone,
        emailSuite: org.data!.email_suite,
        chatApp: org.data!.chat_app,
      },
      player: { profileId: me.id, fullName: me.full_name, department: me.department },
      manager: manager.data
        ? { profileId: manager.data.id, fullName: manager.data.full_name, jobTitle: manager.data.job_title, email: manager.data.email }
        : null,
      people: (people.data ?? []).map((p: { slot: NamedSlot; profile_id: string | null; display_name: string; job_title: string; phone: string }) => ({
        slot: p.slot, profileId: p.profile_id, fullName: p.display_name, jobTitle: p.job_title, phone: p.phone,
      })),
      colleagues: (colleagues.data ?? []).map((c: { id: string; full_name: string; job_title: string | null }) => ({
        profileId: c.id, fullName: c.full_name, jobTitle: c.job_title,
      })),
    };
    return input;
  },
};

Deno.serve((req: Request) => handleRoster(req, deps));
