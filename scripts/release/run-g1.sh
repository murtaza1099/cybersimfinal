#!/usr/bin/env bash
# Release gate G1 against the LOCAL stack only:  bash scripts/release/run-g1.sh l1|l2
#   l1  Level 1, 6 roles x all-safe / all-unsafe (GREP narrows it, PW_FAST= turns screenshots on)
#   l2  Level 2, General, General (Level 1 band Advanced) and IT x 2 server-composed days on the Unity build in
#       public/level2 (GREP narrows it, e.g. GREP="^.*general: day" for one run)
# Keys come from the local stack at run time; they are never printed.
set -o pipefail
cd "$(dirname "$0")/../.."
command -v docker >/dev/null || export PATH="/c/Program Files/Docker/Docker/resources/bin:$PATH"
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(ANON_KEY|SERVICE_ROLE_KEY|API_URL)=' | sed 's/^/export L_/')"
case "$L_API_URL" in http://127.0.0.1:*|http://localhost:*) ;; *) echo "local stack not running, or not local"; exit 1;; esac
export SUPABASE_TEST_URL="$L_API_URL" SUPABASE_TEST_ANON_KEY="$L_ANON_KEY" SUPABASE_TEST_SERVICE_ROLE_KEY="$L_SERVICE_ROLE_KEY"
export BASELINE_KEY=EMP-BASELINE1 PW_GPU=1 PW_FAST="${PW_FAST-1}"
case "$1" in
  l1) export PW_SERVER=v2; args=(tests/visual/level1-v2.spec.ts --grep "${GREP:-one full session per role}");;
  l2) export PW_SERVER=l2; args=(tests/visual/level2-shift.spec.ts ${GREP:+--grep "$GREP"});;
  *) echo "usage: run-g1.sh l1|l2"; exit 2;;
esac
npx playwright test "${args[@]}" 2>&1 | sed -u -E 's/eyJ[A-Za-z0-9._-]+/<redacted>/g'
