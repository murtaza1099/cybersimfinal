// key-login: public endpoint. Exchanges an ORG-/EMP- key for a one-time
// verifyOtp token so the client can establish a Supabase session.
// Never returns the service-role key.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

// Best-effort in-memory rate limit (per warm instance).
const attempts = new Map<string, { count: number; reset: number }>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const max = 10;
  const rec = attempts.get(ip);
  if (!rec || now > rec.reset) {
    attempts.set(ip, { count: 1, reset: now + windowMs });
    return false;
  }
  rec.count++;
  return rec.count > max;
}

// Generic 401 for every failure path (no user enumeration).
function deny(): Response {
  return new Response(JSON.stringify({ error: "invalid_key" }), {
    status: 401,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return deny();

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (rateLimited(ip)) return deny();

  let key: string | undefined;
  try {
    const body = await req.json();
    key = body?.key?.toString().trim();
  } catch {
    return deny();
  }
  if (!key) return deny();

  let email: string | null = null;

  if (key.startsWith("ORG-")) {
    const { data: org } = await admin
      .from("organizations")
      .select("id")
      .eq("org_key", key)
      .maybeSingle();
    if (org) {
      const { data: prof } = await admin
        .from("profiles")
        .select("email")
        .eq("org_id", org.id)
        .eq("role", "org_admin")
        .not("email", "is", null)
        .limit(1)
        .maybeSingle();
      email = prof?.email ?? null;
    }
  } else if (key.startsWith("EMP-")) {
    const { data: prof } = await admin
      .from("profiles")
      .select("email")
      .eq("access_key", key)
      .maybeSingle();
    email = prof?.email ?? null;
  }

  if (!email) return deny();

  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (error || !data?.properties) return deny();

  const p = data.properties;
  // Client: supabase.auth.verifyOtp({ email, token, type: 'magiclink' })
  //     or: supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })
  return new Response(
    JSON.stringify({
      email,
      token: p.email_otp,
      token_hash: p.hashed_token,
      type: "magiclink",
    }),
    { headers: { ...cors, "Content-Type": "application/json" } },
  );
});
