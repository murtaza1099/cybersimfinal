// Task A4: the signed-in player's org block for the Level 2 pack (docs/contracts/level2-shift.md).
// Only real org people (buildRoster); no phones, emails or ids. Replaced by level2-shift/start in Task D3.
import { buildRoster, buildWorld, type WorldInput } from "../_shared/world.ts";

export interface RosterDeps {
  /** Verified user id from the request's JWT, or null. */
  userIdFrom(req: Request): Promise<string | null>;
  /** World input for that user, or null when they have no org. */
  loadWorldInput(userId: string): Promise<WorldInput | null>;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export async function handleRoster(req: Request, deps: RosterDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const userId = await deps.userIdFrom(req);
    if (!userId) return json(401, { error: "unauthorized" });
    const input = await deps.loadWorldInput(userId);
    if (!input) return json(403, { error: "no_org" });
    const world = buildWorld(input, new Date());
    return json(200, { org: { name: world.org.name, domain: world.org.domain, people: buildRoster(input) } });
  } catch {
    return json(500, { error: "roster_unavailable" });
  }
}
