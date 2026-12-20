#!/usr/bin/env bash
# Lint and type-check side by side; fails if either fails.
cd "$(dirname "$0")/../.."
npm run lint & a=$!
npx tsc --noEmit -p tsconfig.app.json & b=$!
r=0; wait $a || { echo "LINT FAILED"; r=1; }; wait $b || { echo "TSC FAILED"; r=1; }
exit $r
