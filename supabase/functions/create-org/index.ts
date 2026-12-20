// create-org: super_admin only. Creates an organization + its org_admin
// auth user (synthetic email) whose profile is created by handle_new_user.
import { createClient } from "jsr:@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});
const json = (body: unknown, status = 200)=>new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json"
    }
  });
function genKey(prefix: string) {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes).map((b)=>b.toString(16).padStart(2, "0")).join("");
  return `${prefix}-${hex.toUpperCase()}`;
}
function randomPassword() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/[^a-zA-Z0-9]/g, "") + "Aa1!";
}
Deno.serve(async (req)=>{
  if (req.method === "OPTIONS") return new Response("ok", {
    headers: cors
  });
  if (req.method !== "POST") return json({
    error: "method_not_allowed"
  }, 405);
  // Verify caller.
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData?.user) return json({
    error: "unauthorized"
  }, 401);
  const { data: caller } = await admin.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
  if (caller?.role !== "super_admin") return json({
    error: "forbidden"
  }, 403);
  const body = await req.json().catch(()=>({}));
  const name = body?.name?.toString().trim();
  if (!name) return json({
    error: "name_required"
  }, 400);
  // Insert org with a unique ORG- key (retry on unique collision).
  let org = null;
  for(let i = 0; i < 5; i++){
    const orgKey = genKey("ORG");
    const { data, error } = await admin.from("organizations").insert({
      name,
      org_key: orgKey
    }).select().single();
    if (!error) {
      org = data;
      break;
    }
    if (error.code !== "23505") return json({
      error: error.message
    }, 400);
  }
  if (!org) return json({
    error: "key_generation_failed"
  }, 500);
  // Create the org_admin auth user; the trigger creates its profile.
  const email = `org-${crypto.randomUUID()}@cybersim.app`;
  const { error: cErr } = await admin.auth.admin.createUser({
    email,
    password: randomPassword(),
    email_confirm: true,
    // role/org in app_metadata: only the service role can set it; handle_new_user reads it there.
    app_metadata: {
      role: "org_admin",
      org_id: org.id
    },
    user_metadata: {
      full_name: `${name} Admin`
    }
  });
  if (cErr) {
    // Roll back the org so we don't leave an admin-less organization.
    await admin.from("organizations").delete().eq("id", org.id);
    return json({
      error: cErr.message
    }, 400);
  }
  return json({
    org,
    orgKey: org.org_key
  });
});
