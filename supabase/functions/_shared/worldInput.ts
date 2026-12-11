// The player's world input (org settings, key people, manager, colleagues) read with the service role.
// Shared by level2-roster (Task A4) and level1-session (Task A5).
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import type { NamedSlot, WorldInput } from "./world.ts";

/** Colleagues fetched per request; buildRoster keeps at most 9. */
const COLLEAGUE_FETCH = 200;

export async function loadWorldInput(admin: SupabaseClient, userId: string): Promise<WorldInput | null> {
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
}
