// Throwaway Edge Function for docs/RELEASE_RUNBOOK.md step R5 (gateway client-IP header check, ENVIRONMENTS.md A3).
// Kept outside supabase/functions on purpose: it is copied to supabase/functions/echo-headers/index.ts only for
// that step, deployed, called, deleted from the project and removed locally again.
// It echoes only the headers key-login's clientIp() reads (supabase/functions/key-login/limits.ts), nothing else.
Deno.serve((req) => {
  const pick = ["x-real-ip", "x-forwarded-for", "cf-connecting-ip", "x-client-ip", "forwarded"];
  const out: Record<string, string | null> = {};
  for (const h of pick) out[h] = req.headers.get(h);
  return new Response(JSON.stringify(out, null, 2), { headers: { "content-type": "application/json" } });
});
