#!/usr/bin/env bash
# Deploy to Vercel (needs a Vercel token with access to the team scope).
set -euo pipefail
: "${VERCEL_TOKEN:?set VERCEL_TOKEN}"; : "${DATABASE_URL:?set DATABASE_URL}"
npx vercel link --yes --project steelman-agent --token "$VERCEL_TOKEN"
printf '%s' "$DATABASE_URL" | npx vercel env add DATABASE_URL production --token "$VERCEL_TOKEN" || true
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
