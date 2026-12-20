// create-employee: org_admin only. Creates an employee auth user in the
// caller's own org and assigns a unique EMP- access key.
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
  // Verify caller and derive their org.
  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData?.user) return json({
    error: "unauthorized"
  }, 401);
  const { data: caller } = await admin.from("profiles").select("role, org_id").eq("id", userData.user.id).maybeSingle();
  if (caller?.role !== "org_admin" || !caller?.org_id) {
    return json({
      error: "forbidden"
    }, 403);
  }
  const callerOrg = caller.org_id;
  const body = await req.json().catch(()=>({}));
  const fullName = body?.full_name?.toString().trim();
  if (!fullName) return json({
    error: "full_name_required"
  }, 400);
  const email = body?.email?.toString().trim() || `emp-${crypto.randomUUID()}@cybersim.app`;
  const jobRole = body?.job_role != null ? body.job_role.toString() : null;
  const age = body?.age != null && body.age !== "" ? Number(body.age) : null;
  const gender = body?.gender != null ? body.gender.toString() : null;
  // Create employee auth user; trigger creates the profile in the caller's org.
  const { data: created, error: cErr } = await admin.auth.admin.createUser({
    email,
    password: randomPassword(),
    email_confirm: true,
    // role/org in app_metadata: only the service role can set it; handle_new_user reads it there.
    app_metadata: {
      role: "employee",
      org_id: callerOrg
    },
    user_metadata: {
      full_name: fullName
    }
  });
  if (cErr || !created?.user) return json({
    error: cErr?.message ?? "create_failed"
  }, 400);
  const uid = created.user.id;
  const patch: Record<string, unknown> = {
    full_name: fullName
  };
  if (jobRole !== null) patch.job_role = jobRole;
  if (age !== null && !Number.isNaN(age)) patch.age = age;
  if (gender !== null) patch.gender = gender;
  // Assign a unique EMP- key (retry on unique collision).
  let employee = null;
  let empKey = null;
  for(let i = 0; i < 5; i++){
    const candidate = genKey("EMP");
    const { data, error } = await admin.from("profiles").update({
      ...patch,
      access_key: candidate
    }).eq("id", uid).select().single();
    if (!error) {
      employee = data;
      empKey = candidate;
      break;
    }
    if (error.code !== "23505") return json({
      error: error.message
    }, 400);
  }
  if (!empKey) {
    // Could not assign a key: remove the orphan auth user.
    await admin.auth.admin.deleteUser(uid);
    return json({
      error: "key_generation_failed"
    }, 500);
  }
  return json({
    employee,
    empKey
  });
});
