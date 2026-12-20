#!/usr/bin/env bash
# Fingerprint of everything the Level 2 gate run depends on (unit tests left out). Fails if any of it is uncommitted,
# because the fingerprint is taken from git. Usage: g1-fingerprint.sh [commit]   (default: the working tree = HEAD)
set -euo pipefail
cd "$(dirname "$0")/../.."
P=(src supabase/functions supabase/migrations public content/build index.html package.json package-lock.json vite.config.ts
   playwright.config.ts tests/visual/level2-shift.spec.ts scripts/release/run-g1.sh scripts/local/seed-baseline-user.ts)
if [ $# -eq 0 ] && [ -n "$(git status --porcelain -- "${P[@]}")" ]; then echo "uncommitted changes" >&2; exit 1; fi
git ls-tree -r "${1:-HEAD}" -- "${P[@]}" | grep -vE '\.test\.tsx?$' | git hash-object --stdin
