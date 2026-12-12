#!/bin/sh
# Run all edge functions locally with Deno (no Docker needed) on http://localhost:8000/<function-name>.
# Needs supabase/functions/.env (git-ignored): SUPABASE_URL, SUPABASE_ANON_KEY,
# AI_PROVIDER / AI_MODEL / AI_API_KEY, and for Garmin GARMIN_API_KEY + GARMIN_OWNER_EMAIL.
# Point the app at it with VITE_FUNCTIONS_URL=http://localhost:8000 in web/.env.local.
set -e
cd "$(dirname "$0")/../supabase/functions"
exec npx -y deno@2.9.9 run --allow-net --allow-env --allow-read --allow-sys --env-file=.env dev-server.ts
