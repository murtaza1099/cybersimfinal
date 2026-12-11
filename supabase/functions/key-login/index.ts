// key-login: public endpoint. Exchanges an ORG-/EMP- key for a one-time
// verifyOtp token so the client can establish a Supabase session.
// Never returns the service-role key.
// Rate limit (Task A3): 5 failures from one IP hash within 10 min -> 429 for 15 min,
// stored in public.login_attempts (service role only). Logic lives in handler.ts / limits.ts.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleKeyLogin, type KeyLoginDeps } from "./handler.ts";
import { hashIp } from "./limits.ts";

const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Secret for hashing IPs; falls back to the service-role key so no extra setup is needed.
const ipSecret = Deno.env.get("KEY_LOGIN_IP_SECRET") || serviceKey;
const PRUNE_AFTER_MS = 24 * 60 * 60_000;

const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const deps: KeyLoginDeps = {
  now: () => Date.now(),
  hashIp: (ip) => hashIp(ip, ipSecret),

  async recentFailures(ipHash, sinceMs) {
    const { data, error } = await admin
      .from("login_attempts")
      .select("attempted_at")
      .eq("ip_hash", ipHash)
      .gte("attempted_at", new Date(sinceMs).toISOString())
      .order("attempted_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []).map((r: { attempted_at: string }) => Date.parse(r.attempted_at));
  },

  async recordFailure(ipHash, keyPrefix, atMs) {
    const { error } = await admin
      .from("login_attempts")
      .insert({ ip_hash: ipHash, key_prefix: keyPrefix, attempted_at: new Date(atMs).toISOString() });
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
