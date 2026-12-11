// key-login: public endpoint. Exchanges an ORG-/EMP- key for a one-time
// verifyOtp token so the client can establish a Supabase session.
// Never returns the service-role key.
// Rate limits (Task A3): per submitted key 5 failures / 10 min, per IP 50 failures / 10 min -> 429 for 15 min,
// stored in public.login_attempts (service role only). Logic lives in handler.ts / limits.ts.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleKeyLogin, type KeyLoginDeps } from "./handler.ts";
import { hashIp, hashKey } from "./limits.ts";

const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Secret for hashing IPs and keys; falls back to the service-role key so no extra setup is needed.
const hashSecret = Deno.env.get("KEY_LOGIN_HASH_SECRET") || serviceKey;
const PRUNE_AFTER_MS = 24 * 60 * 60_000;

const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const deps: KeyLoginDeps = {
  now: () => Date.now(),
  hashIp: (ip) => hashIp(ip, hashSecret),
  hashKey: (key) => hashKey(key, hashSecret),

  async recentFailures(ipHash, keyHash, sinceMs) {
    const since = new Date(sinceMs).toISOString();
    const times = async (column: "ip_hash" | "key_hash", value: string) => {
      const { data, error } = await admin
        .from("login_attempts")
        .select("attempted_at")
        .eq(column, value)
        .gte("attempted_at", since)
        .order("attempted_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).map((r: { attempted_at: string }) => Date.parse(r.attempted_at));
    };
    const [ip, key] = await Promise.all([times("ip_hash", ipHash), times("key_hash", keyHash)]);
    return { ip, key };
  },

  async recordFailure({ ipHash, keyHash, keyPrefix }, atMs) {
    const { error } = await admin
      .from("login_attempts")
      .insert({ ip_hash: ipHash, key_hash: keyHash, key_prefix: keyPrefix, attempted_at: new Date(atMs).toISOString() });
    if (error) throw error;
    // Keep the table small; old rows can no longer affect a decision.
    await admin.from("login_attempts").delete().lt("attempted_at", new Date(atMs - PRUNE_AFTER_MS).toISOString());
  },

  async findEmail(key) {
    if (key.startsWith("ORG-")) {
      const { data: org } = await admin.from("organizations").select("id").eq("org_key", key).maybeSingle();
      if (!org) return null;
      const { data: prof } = await admin
        .from("profiles")
        .select("email")
        .eq("org_id", org.id)
        .eq("role", "org_admin")
        .not("email", "is", null)
        .limit(1)
        .maybeSingle();
      return prof?.email ?? null;
    }
    if (key.startsWith("EMP-")) {
      const { data: prof } = await admin.from("profiles").select("email").eq("access_key", key).maybeSingle();
      return prof?.email ?? null;
    }
    return null;
  },

  async issueOtp(email) {
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !data?.properties) return null;
    // Client: supabase.auth.verifyOtp({ email, token, type: 'magiclink' })
    return { token: data.properties.email_otp, token_hash: data.properties.hashed_token };
  },
};

Deno.serve((req: Request) => handleKeyLogin(req, deps));
