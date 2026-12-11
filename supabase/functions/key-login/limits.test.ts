// Task A3: server-side rate limit on access-key login.
import { describe, expect, it } from "vitest";
import { clientIp, hashIp, isRateLimited, lockedUntil, LOCK_MS, WINDOW_MS } from "./limits.ts";
import { handleKeyLogin, type KeyLoginDeps } from "./handler.ts";

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);
const at = (...mins: number[]) => mins.map((m) => T0 + m * MIN);

describe("isRateLimited (5 failures from one IP hash within 10 min -> limited for 15 min)", () => {
  it("constants", () => { expect(WINDOW_MS).toBe(10 * MIN); expect(LOCK_MS).toBe(15 * MIN); });
  it("4 failures within 10 min: not limited", () => expect(isRateLimited(at(0, 1, 2, 3), T0 + 4 * MIN)).toBe(false));
  it("5 failures within 10 min: limited", () => expect(isRateLimited(at(0, 1, 2, 3, 4), T0 + 4 * MIN)).toBe(true));
  it("5 failures exactly 10 min apart still count", () => expect(isRateLimited(at(0, 2, 4, 6, 10), T0 + 10 * MIN)).toBe(true));
  it("limited for 15 min after the 5th failure, then free", () => {
    const f = at(0, 1, 2, 3, 4);
    expect(lockedUntil(f, T0 + 4 * MIN)).toBe(T0 + 19 * MIN);
    expect(isRateLimited(f, T0 + 19 * MIN - 1)).toBe(true);
    expect(isRateLimited(f, T0 + 19 * MIN)).toBe(false);
  });
  it("5 failures spread over more than 10 min: not limited", () =>
    expect(isRateLimited(at(0, 3, 6, 9, 12), T0 + 12 * MIN)).toBe(false));
  it("any 5 within 10 min counts, in any order", () =>
    expect(isRateLimited(at(15, 0, 12, 11, 14, 13), T0 + 15 * MIN)).toBe(true));
  it("no failures: not limited", () => expect(lockedUntil([], T0)).toBeNull());
});

describe("clientIp / hashIp", () => {
  const req = (h: Record<string, string>) => new Request("http://x/key-login", { method: "POST", headers: h });
  it("uses x-real-ip (set by the gateway), then the first x-forwarded-for entry", () => {
    expect(clientIp(req({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("2.2.2.2");
    expect(clientIp(req({ "x-forwarded-for": " 3.3.3.3 , 4.4.4.4" }))).toBe("3.3.3.3");
    expect(clientIp(req({}))).toBe("unknown");
  });
  it("ignores cf-connecting-ip: the local gateway passes a client-sent value through (spoofable)", () => {
    expect(clientIp(req({ "cf-connecting-ip": "1.1.1.1", "x-real-ip": "2.2.2.2" }))).toBe("2.2.2.2");
    expect(clientIp(req({ "cf-connecting-ip": "1.1.1.1" }))).toBe("unknown");
  });
  it("hashIp is a keyed hex hash: stable, never the raw IP, different per secret", async () => {
    const a = await hashIp("10.0.0.1", "s1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashIp("10.0.0.1", "s1")).toBe(a);
    expect(await hashIp("10.0.0.2", "s1")).not.toBe(a);
    expect(await hashIp("10.0.0.1", "s2")).not.toBe(a);
  });
});

// In-memory fakes for the handler.
function fakeDeps(over: Partial<KeyLoginDeps> = {}) {
  const rows: { ipHash: string; keyPrefix: string; at: number }[] = [];
  let clock = T0;
  const deps: KeyLoginDeps = {
    now: () => clock,
    hashIp: async (ip) => `h(${ip})`,
    recentFailures: async (ipHash, sinceMs) => rows.filter((r) => r.ipHash === ipHash && r.at >= sinceMs).map((r) => r.at),
    recordFailure: async (ipHash, keyPrefix, atMs) => { rows.push({ ipHash, keyPrefix, at: atMs }); },
    findEmail: async (key) => (key === "EMP-GOOD0001" ? "good@test.invalid" : null),
    issueOtp: async () => ({ token: "123456", token_hash: "hash" }),
    ...over,
  };
  return { deps, rows, advance: (ms: number) => { clock += ms; } };
}
const post = (body: unknown, ip = "9.9.9.9") =>
  new Request("http://x/key-login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("handleKeyLogin", () => {
  it("generic error text identical for unknown key and wrong key", async () => {
    const cases = [
      post({ key: "EMP-NOSUCHKEY" }), // wrong key, right format
      post({ key: "ORG-NOSUCHKEY" }),
      post({ key: "XYZ-UNKNOWN" }), // unknown key type
      post({ key: "" }),
      post("not json"),
    ];
    const out = await Promise.all(cases.map(async (r) => {
      const res = await handleKeyLogin(r, fakeDeps().deps);
      return `${res.status} ${await res.text()}`;
    }));
    expect(new Set(out).size).toBe(1);
    expect(out[0]).toBe('401 {"error":"invalid_key"}');
  });

  it("6 bad keys from one IP: 5 x 401, 6th 429 with Retry-After", async () => {
    const { deps, advance } = fakeDeps();
    const statuses: number[] = [];
    let last: Response | undefined;
    for (let i = 0; i < 6; i++) {
      last = await handleKeyLogin(post({ key: `EMP-BAD${i}` }), deps);
      statuses.push(last.status);
      advance(10_000);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect(await last!.json()).toEqual({ error: "too_many_attempts" });
    expect(Number(last!.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("a locked IP is refused even with a valid key; other IPs are not affected", async () => {
    const { deps } = fakeDeps();
    for (let i = 0; i < 5; i++) await handleKeyLogin(post({ key: "EMP-BAD" }), deps);
    expect((await handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps)).status).toBe(429);
    expect((await handleKeyLogin(post({ key: "EMP-GOOD0001" }, "8.8.8.8"), deps)).status).toBe(200);
  });

  it("records only failures, by IP hash and key type prefix, never the raw IP or key", async () => {
    const { deps, rows } = fakeDeps();
    await handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps);
    await handleKeyLogin(post({ key: "EMP-SECRET99" }), deps);
    expect(rows).toEqual([{ ipHash: "h(9.9.9.9)", keyPrefix: "EMP-", at: T0 }]);
  });

  it("refused attempts are not recorded, so the lock ends 15 min after the 5th failure", async () => {
    const { deps, rows, advance } = fakeDeps();
    for (let i = 0; i < 5; i++) await handleKeyLogin(post({ key: "EMP-BAD" }), deps);
    for (let i = 0; i < 3; i++) { advance(MIN); await handleKeyLogin(post({ key: "EMP-BAD" }), deps); }
    expect(rows).toHaveLength(5);
    advance(12 * MIN); // T0 + 15 min
    expect((await handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps)).status).toBe(200);
  });

  it("success returns the OTP payload", async () => {
    const res = await handleKeyLogin(post({ key: " EMP-GOOD0001 " }), fakeDeps().deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: "good@test.invalid", token: "123456", token_hash: "hash", type: "magiclink" });
  });

  it("limiter store errors fail closed with the generic error", async () => {
    const { deps } = fakeDeps({ recentFailures: async () => { throw new Error("db down"); } });
    const res = await handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps);
    expect(`${res.status} ${await res.text()}`).toBe('401 {"error":"invalid_key"}');
  });

  it("OPTIONS answers CORS; GET is the generic error", async () => {
    const { deps } = fakeDeps();
    const opt = await handleKeyLogin(new Request("http://x/key-login", { method: "OPTIONS" }), deps);
    expect(opt.status).toBe(200);
    expect(opt.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    expect((await handleKeyLogin(new Request("http://x/key-login"), deps)).status).toBe(401);
  });
});
