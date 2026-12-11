// Task A3: access-key login rate limits. Pure helpers, shared by the Edge Function (Deno) and Vitest.
// Offices share one public IP, so the tight limit is per submitted key; per IP there is only a high backstop.

export interface Limit { max: number; windowMs: number; lockMs: number }
const MIN = 60_000;
/** Per submitted key: 5 failures within 10 min lock that key for 15 min. */
export const KEY_LIMIT: Limit = { max: 5, windowMs: 10 * MIN, lockMs: 15 * MIN };
/** Per IP (backstop against guessing many keys): 50 failures within 10 min lock that IP for 15 min. */
export const IP_LIMIT: Limit = { max: 50, windowMs: 10 * MIN, lockMs: 15 * MIN };
/** Failures older than this can no longer affect a decision; the store only needs to return newer ones. */
export const LOOKBACK_MS = Math.max(KEY_LIMIT.windowMs + KEY_LIMIT.lockMs, IP_LIMIT.windowMs + IP_LIMIT.lockMs);

/** End of the current lock (ms), or null when not locked. `failures` = failure times (ms) for one key or IP. */
export function lockedUntil(failures: number[], now: number, limit: Limit): number | null {
  const t = [...failures].sort((a, b) => a - b);
  let until: number | null = null;
  for (let i = limit.max - 1; i < t.length; i++) {
    if (t[i] - t[i - (limit.max - 1)] <= limit.windowMs) {
      const end = t[i] + limit.lockMs;
      if (end > now && (until === null || end > until)) until = end;
    }
  }
  return until;
}

export function isRateLimited(failures: number[], now: number, limit: Limit): boolean {
  return lockedUntil(failures, now, limit) !== null;
}

/**
 * Client IP for rate limiting. x-real-ip is overwritten by the gateway (verified on the local stack: a client-sent
 * value is ignored). cf-connecting-ip is NOT used: the local gateway passes a client-sent value through, so it could
 * be rotated to dodge the limit. Hosted behaviour is unverified; see docs/ENVIRONMENTS.md (A3).
 */
export function clientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** HMAC-SHA256(secret, value) as hex: raw IPs and keys are never stored and cannot be brute-forced without the secret. */
async function hmacHex(value: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const hashIp = (ip: string, secret: string) => hmacHex(`ip:${ip}`, secret);
export const hashKey = (key: string, secret: string) => hmacHex(`key:${key}`, secret);
