#!/usr/bin/env bash
# Rollback rehearsal for migrations 0006–0010 (spec §10a, plan Task E1 Step 3) on the LOCAL Supabase stack only.
# It talks to the local database container and runs `supabase db reset` without --remote / --db-url.
#
#   1. reset to 0005 (= production before A1)  -> dump A
#   2. reset to 0010                            -> dump B
#   3. run rollback/0010_down … 0006_down       -> dump C, must equal A
#   4. re-apply migrations 0006 … 0010           -> dump D, must equal B
# Then run `npm run test:db` yourself (one heavy step at a time). Output: tmp/rehearsal/.
set -euo pipefail

DB=supabase_db_cybersimfinal-1
OUT=tmp/rehearsal
cd "$(dirname "$0")/../.."
command -v docker >/dev/null || export PATH="/c/Program Files/Docker/Docker/resources/bin:$PATH"
docker inspect "$DB" >/dev/null 2>&1 || { echo "local stack not running ($DB); run npx supabase start"; exit 1; }
mkdir -p "$OUT"

psql_file() { docker exec -i "$DB" psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 -f - < "$1"; }
dump() {
  # Schema of what 0006–0010 touch: public, private and the triggers on auth.users. Ownership-independent.
  docker exec "$DB" pg_dump -U postgres -d postgres --schema-only --no-owner --schema=public --schema=private \
    | grep -v '^--' | grep -v '^SET ' | grep -Ev '^\\(un)?restrict ' | grep -v '^SELECT pg_catalog.set_config' | sed '/^$/d' > "$OUT/$1.sql"
  docker exec "$DB" psql -X -At -U postgres -d postgres -c \
    "select tgname || ' ' || pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal order by 1" \
    >> "$OUT/$1.sql"
  echo "dump $1: $(wc -l < "$OUT/$1.sql") lines"
}

echo "== 1. local reset to 0005"; npx supabase db reset --version 0005 >"$OUT/reset-0005.log" 2>&1; dump A-0005
echo "== 2. local reset to 0010"; npx supabase db reset >"$OUT/reset-0010.log" 2>&1; dump B-0010
echo "== 3. rollback 0010 → 0006"
for v in 0010 0009 0008 0007 0006; do echo "   ${v}_down"; psql_file "supabase/rollback/${v}_down.sql"; done
dump C-down
echo "== 4. re-apply 0006 → 0010"
for f in supabase/migrations/0006_*.sql supabase/migrations/0007_*.sql supabase/migrations/0008_*.sql \
         supabase/migrations/0009_*.sql supabase/migrations/0010_*.sql; do echo "   $f"; psql_file "$f"; done
dump D-up

ok=0
if diff -u "$OUT/A-0005.sql" "$OUT/C-down.sql" > "$OUT/diff-down.txt"; then echo "PASS down: schema equals 0005"; else echo "FAIL down: see $OUT/diff-down.txt"; ok=1; fi
if diff -u "$OUT/B-0010.sql" "$OUT/D-up.sql" > "$OUT/diff-up.txt"; then echo "PASS up: schema equals 0010"; else echo "FAIL up: see $OUT/diff-up.txt"; ok=1; fi
exit $ok
