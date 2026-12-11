// Task A3: access-key login rate limit. Pure helpers, shared by the Edge Function (Deno) and Vitest.

export const MAX_FAILURES = 5;
export const WINDOW_MS = 10 * 60_000; // 5 failures within 10 minutes ...
export const LOCK_MS = 15 * 60_000; // ... lock that IP hash for 15 minutes after the 5th
/** Failures older than this can no longer affect a decision; the store only needs to return newer ones. */
export const LOOKBACK_MS = WINDOW_MS + LOCK_MS;

/** End of the current lock (ms), or null when not locked. `failures` = failure times (ms) for one IP hash. */
export function lockedUntil(failures: number[], now: number): number | null {
  const t = [...failures].sort((a, b) => a - b);
  let until: number | null = null;
  for (let i = MAX_FAILURES - 1; i < t.length; i++) {
    if (t[i] - t[i - (MAX_FAILURES - 1)] <= WINDOW_MS) {
      const end = t[i] + LOCK_MS;
      if (end > now && (until === null || end > until)) until = end;
    }
  }
  return until;
}

export function isRateLimited(failures: number[], now: number): boolean {
  return lockedUntil(failures, now) !== null;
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

/** HMAC-SHA256(secret, ip) as hex, so raw IPs are never stored and cannot be brute-forced without the secret. */
export async function hashIp(ip: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(ip)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
