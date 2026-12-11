// Task A3 (+ approved change): access-key login rate limits.
// Per submitted key: 5 failures in 10 min -> that key locked 15 min.
// Per IP (backstop for shared office IPs): 50 failures in 10 min -> that IP locked 15 min.
import { describe, expect, it } from "vitest";
import { clientIp, hashIp, hashKey, IP_LIMIT, isRateLimited, KEY_LIMIT, lockedUntil } from "./limits.ts";
import { handleKeyLogin, type KeyLoginDeps } from "./handler.ts";

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);
const at = (...mins: number[]) => mins.map((m) => T0 + m * MIN);
const many = (n: number, stepMs: number) => Array.from({ length: n }, (_, i) => T0 + i * stepMs);

describe("limits", () => {
  it("constants", () => {
    expect(KEY_LIMIT).toEqual({ max: 5, windowMs: 10 * MIN, lockMs: 15 * MIN });
    expect(IP_LIMIT).toEqual({ max: 50, windowMs: 10 * MIN, lockMs: 15 * MIN });
  });
});

describe("per-key limit (5 failures within 10 min -> locked 15 min)", () => {
  it("4 failures within 10 min: not limited", () => expect(isRateLimited(at(0, 1, 2, 3), T0 + 4 * MIN, KEY_LIMIT)).toBe(false));
  it("5 failures within 10 min: limited", () => expect(isRateLimited(at(0, 1, 2, 3, 4), T0 + 4 * MIN, KEY_LIMIT)).toBe(true));
  it("5 failures exactly 10 min apart still count", () => expect(isRateLimited(at(0, 2, 4, 6, 10), T0 + 10 * MIN, KEY_LIMIT)).toBe(true));
  it("locked for 15 min after the 5th failure, then free", () => {
    const f = at(0, 1, 2, 3, 4);
    expect(lockedUntil(f, T0 + 4 * MIN, KEY_LIMIT)).toBe(T0 + 19 * MIN);
    expect(isRateLimited(f, T0 + 19 * MIN - 1, KEY_LIMIT)).toBe(true);
    expect(isRateLimited(f, T0 + 19 * MIN, KEY_LIMIT)).toBe(false);
  });
  it("5 failures spread over more than 10 min: not limited", () =>
    expect(isRateLimited(at(0, 3, 6, 9, 12), T0 + 12 * MIN, KEY_LIMIT)).toBe(false));
  it("any 5 within 10 min counts, in any order", () =>
    expect(isRateLimited(at(15, 0, 12, 11, 14, 13), T0 + 15 * MIN, KEY_LIMIT)).toBe(true));
  it("no failures: not limited", () => expect(lockedUntil([], T0, KEY_LIMIT)).toBeNull());
});

describe("per-IP backstop (50 failures within 10 min -> locked 15 min)", () => {
  it("49 failures within 10 min: not limited", () => expect(isRateLimited(many(49, 10_000), T0 + 9 * MIN, IP_LIMIT)).toBe(false));
  it("50 failures within 10 min: limited for 15 min after the 50th", () => {
    const f = many(50, 10_000); // 50th at T0 + 490 s
    expect(lockedUntil(f, T0 + 490_000, IP_LIMIT)).toBe(T0 + 490_000 + 15 * MIN);
  });
  it("50 failures spread over more than 10 min: not limited", () =>
    expect(isRateLimited(many(50, 13_000), T0 + 11 * MIN, IP_LIMIT)).toBe(false));
});

describe("clientIp / hashes", () => {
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
  it("hashIp / hashKey are keyed hex hashes: stable, never the raw value, separate namespaces", async () => {
    const a = await hashIp("10.0.0.1", "s1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashIp("10.0.0.1", "s1")).toBe(a);
    expect(await hashIp("10.0.0.2", "s1")).not.toBe(a);
    expect(await hashIp("10.0.0.1", "s2")).not.toBe(a);
    expect(await hashKey("10.0.0.1", "s1")).not.toBe(a);
    expect(await hashKey("EMP-X", "s1")).toMatch(/^[0-9a-f]{64}$/);
  });
});

// In-memory fakes for the handler.
type Row = { ipHash: string; keyHash: string; keyPrefix: string; at: number };
function fakeDeps(over: Partial<KeyLoginDeps> = {}) {
  const rows: Row[] = [];
  let clock = T0;
  const deps: KeyLoginDeps = {
    now: () => clock,
    hashIp: async (ip) => `ip(${ip})`,
    hashKey: async (key) => `key(${key})`,
    recentFailures: async (ipHash, keyHash, sinceMs) => ({
      ip: rows.filter((r) => r.ipHash === ipHash && r.at >= sinceMs).map((r) => r.at),
      key: rows.filter((r) => r.keyHash === keyHash && r.at >= sinceMs).map((r) => r.at),
    }),
    recordFailure: async (f, atMs) => { rows.push({ ...f, at: atMs }); },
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
const status = async (p: Promise<Response>) => (await p).status;

describe("handleKeyLogin", () => {
  it("generic error text identical for unknown key and wrong key", async () => {
    const cases = [post({ key: "EMP-NOSUCHKEY" }), post({ key: "ORG-NOSUCHKEY" }), post({ key: "XYZ-UNKNOWN" }), post({ key: "" }), post("not json")];
    const out = await Promise.all(cases.map(async (r) => {
      const res = await handleKeyLogin(r, fakeDeps().deps);
      return `${res.status} ${await res.text()}`;
    }));
    expect(new Set(out).size).toBe(1);
    expect(out[0]).toBe('401 {"error":"invalid_key"}');
  });

  it("same wrong key 6 times: 5 x 401, 6th 429 with Retry-After", async () => {
    const { deps, advance } = fakeDeps();
    const codes: number[] = [];
    let last: Response | undefined;
    for (let i = 0; i < 6; i++) { last = await handleKeyLogin(post({ key: "EMP-TYPO0001" }), deps); codes.push(last.status); advance(10_000); }
    expect(codes).toEqual([401, 401, 401, 401, 401, 429]);
    expect(await last!.json()).toEqual({ error: "too_many_attempts" });
    expect(Number(last!.headers.get("Retry-After"))).toBe(900 - 10); // lock runs from the 5th failure
  });

  it("an office behind one IP: one locked key does not lock other keys from the same IP", async () => {
    const { deps } = fakeDeps();
    for (let i = 0; i < 5; i++) await handleKeyLogin(post({ key: "EMP-TYPO0001" }), deps);
    expect(await status(handleKeyLogin(post({ key: "EMP-TYPO0001" }), deps))).toBe(429);
    expect(await status(handleKeyLogin(post({ key: "EMP-OTHER002" }), deps))).toBe(401);
    expect(await status(handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps))).toBe(200);
  });

  it("the same key is locked from every IP", async () => {
    const { deps } = fakeDeps();
    for (let i = 0; i < 5; i++) await handleKeyLogin(post({ key: "EMP-TYPO0001" }, `10.0.0.${i}`), deps);
    expect(await status(handleKeyLogin(post({ key: "EMP-TYPO0001" }, "10.9.9.9"), deps))).toBe(429);
  });

  it("per-IP backstop: 50 failures (different keys) from one IP -> 429 for every key, other IPs unaffected", async () => {
    const { deps, advance } = fakeDeps();
    for (let i = 0; i < 49; i++) { await handleKeyLogin(post({ key: `EMP-GUESS${i}` }), deps); advance(5_000); }
    expect(await status(handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps))).toBe(200);
    expect(await status(handleKeyLogin(post({ key: "EMP-GUESS49" }), deps))).toBe(401); // 50th failure
    expect(await status(handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps))).toBe(429);
    expect(await status(handleKeyLogin(post({ key: "EMP-GOOD0001" }, "8.8.8.8"), deps))).toBe(200);
  });

  it("records only failures: IP hash, key hash, key type prefix; never the raw IP or key", async () => {
    const { deps, rows } = fakeDeps();
    await handleKeyLogin(post({ key: "EMP-GOOD0001" }), deps);
    await handleKeyLogin(post({ key: " EMP-SECRET99 " }), deps);
    expect(rows).toEqual([{ ipHash: "ip(9.9.9.9)", keyHash: "key(EMP-SECRET99)", keyPrefix: "EMP-", at: T0 }]);
  });

  it("refused attempts are not recorded, so the lock ends 15 min after the 5th failure", async () => {
    const { deps, rows, advance } = fakeDeps();
    for (let i = 0; i < 5; i++) await handleKeyLogin(post({ key: "EMP-TYPO0001" }), deps);
    for (let i = 0; i < 3; i++) { advance(MIN); await handleKeyLogin(post({ key: "EMP-TYPO0001" }), deps); }
    expect(rows).toHaveLength(5);
    advance(12 * MIN); // T0 + 15 min
    expect(await status(handleKeyLogin(post({ key: "EMP-TYPO0001" }), deps))).toBe(401);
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
