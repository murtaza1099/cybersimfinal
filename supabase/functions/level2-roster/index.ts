// level2-roster (JWT required): the signed-in player's org name, domain and real org people for the Level 2 pack.
// Employees cannot read organization_people or other profiles (RLS), so this runs with the service role and
// returns only what docs/contracts/level2-shift.md allows. Logic: handler.ts. Replaced by level2-shift in Task D3.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleRoster, type RosterDeps } from "./handler.ts";
import { loadWorldInput } from "../_shared/worldInput.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const deps: RosterDeps = {
  async userIdFrom(req) {
    const jwt = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!jwt) return null;
    const { data, error } = await admin.auth.getUser(jwt);
    return error ? null : data.user?.id ?? null;
  },

  loadWorldInput: (userId) => loadWorldInput(admin, userId),
};

Deno.serve((req: Request) => handleRoster(req, deps));
