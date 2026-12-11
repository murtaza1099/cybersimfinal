// Task A3: key-login request logic with injected dependencies (index.ts wires Supabase; tests use fakes).
import { clientIp, lockedUntil, LOOKBACK_MS } from "./limits.ts";

export interface KeyLoginDeps {
  now(): number;
  hashIp(ip: string): Promise<string>;
  /** Failure times (ms) for this IP hash at or after `sinceMs`. */
  recentFailures(ipHash: string, sinceMs: number): Promise<number[]>;
  recordFailure(ipHash: string, keyPrefix: string, atMs: number): Promise<void>;
  /** Email of the account the ORG-/EMP- key logs into, or null. */
  findEmail(key: string): Promise<string | null>;
  issueOtp(email: string): Promise<{ token: string; token_hash: string } | null>;
}

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", ...extra } });

// One generic 401 for every bad-key path (no key enumeration).
const deny = () => json(401, { error: "invalid_key" });

export async function handleKeyLogin(req: Request, deps: KeyLoginDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return deny();

  try {
    const now = deps.now();
    const ipHash = await deps.hashIp(clientIp(req));
    const until = lockedUntil(await deps.recentFailures(ipHash, now - LOOKBACK_MS), now);
    // Refused attempts are not recorded, so hammering does not extend the lock.
    if (until !== null) {
      return json(429, { error: "too_many_attempts" }, { "Retry-After": String(Math.ceil((until - now) / 1000)) });
    }

    let key = "";
    try {
      const body = await req.json();
      key = typeof body?.key === "string" ? body.key.trim() : "";
    } catch {
      key = "";
    }

    const email = key.startsWith("ORG-") || key.startsWith("EMP-") ? await deps.findEmail(key) : null;
    const otp = email ? await deps.issueOtp(email) : null;
    if (!email || !otp) {
      await deps.recordFailure(ipHash, key.slice(0, 4), now);
      return deny();
    }
    return json(200, { email, token: otp.token, token_hash: otp.token_hash, type: "magiclink" });
  } catch {
    // Fail closed: limiter or lookup errors never let a request through.
    return deny();
  }
}
