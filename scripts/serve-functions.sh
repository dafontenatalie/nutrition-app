#!/bin/sh
# Run the extract-nutrition edge function locally with Deno (no Docker needed), on http://localhost:8000.
# Needs supabase/functions/.env with SUPABASE_URL, SUPABASE_ANON_KEY and AI_PROVIDER / AI_MODEL / AI_API_KEY (git-ignored).
# Point the app at it with VITE_FUNCTIONS_URL=http://localhost:8000 in web/.env.local.
set -e
cd "$(dirname "$0")/../supabase/functions"
exec npx -y deno@2.9.9 run --allow-net --allow-env --allow-read --allow-sys --env-file=.env extract-nutrition/index.ts
