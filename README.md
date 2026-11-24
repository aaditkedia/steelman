# Steelman: investor prep agent for founders

**The skeptical VC partner you rehearse with before the real one. It asks the hard questions. You decide.**

**Live:** https://steelman-agent-opal.vercel.app (free, no account)

Built for the [AI Agents for Founders Challenge, HETIC 2026](https://ai-agents-founders-hetic-26.devpost.com/).

Steelman automates one founder task: **getting a pitch ready for a first investor meeting**. Paste your deck text or one-pager. The agent extracts every investor-relevant claim (each quote verified word for word against your text), runs fixed red-flag checks, asks the 6–8 hardest partner questions, and pushes back on your answers. You review every claim, write every answer, and sign off the final brief. The agent never writes your answers and takes no external action.

## Flow (3 agent steps, 4 human checkpoints)

| # | Who | Step |
|---|-----|------|
| 0 | Founder | Guess your own readiness (0–100) before the agent runs (calibration) |
| 1 | Agent | Extract claims → section, evidence type, risk; quotes verified; heuristic red flags; Sequoia-outline coverage |
| 2 | Founder | **Checkpoint:** confirm / correct / mark as assumption / overrule (reason required) / remove each claim |
| 3 | Agent | Partner questions tied to claim IDs, respecting founder decisions |
| 4 | Founder | **Checkpoint:** answer in your own words (hints unlock after a 20-word draft) |
| 5 | Agent | Pushback: strong / partial / dodged + sharper follow-up, cross-checked by a rules engine |
| 6 | Founder | **Checkpoint:** answer follow-ups or disagree; review score vs. your guess; sign off brief (Markdown / PDF / view-only link) |

## Free models only (Equal Access policy)

1. **Pollinations anonymous free tier → GPT-OSS 20B (open-weight)**, no key needed (default).
2. **Groq free tier → Llama 3.3 70B**, only if the founder pastes their own key (kept in the browser, sent per request, never stored).
3. **Rules engine** (TypeScript, no model): full fallback, so a run never dead-ends.

Normal run: 3 model calls (≈4k–9k tokens), up to 6 with validation retries. Every step's engine, model, latency, tokens and attempts are shown in the in-app **Agent trace**.

## Stack

React 19 + TypeScript + Vite · Vercel serverless functions (`api/`) · Neon Postgres + Drizzle ORM · Vitest.

```
api/agent.ts       extract | questions | grade (model router + validation + rules fallback)
api/session.ts     create / load / autosave / delete sessions (random edit + view tokens)
api/stats.ts       aggregate measured active minutes across finished sessions
api/_lib/llm.ts    free-model router: validate → retry with error → next provider → rules
src/shared/agent.ts  rules engine: quote verification, heuristics, coverage, grading, readiness, brief
src/pages/         Landing, Start, Room (the session), Method (docs for judges), Mine
```

## Run it locally

```bash
npm install
cp .env.example .env    # set DATABASE_URL to any Postgres (Neon free tier works)
set -a; . ./.env; set +a
npx drizzle-kit push    # creates the sessions table
npm run build
npx tsx scripts/local-server.ts   # http://localhost:4173 (serves dist + api/)
npm test                # unit tests for the rules engine
node --import tsx scripts/e2e-api.mjs   # end-to-end API run against BASE (default localhost)
```

Deploy: `vercel link`, add `DATABASE_URL` as an env var, `vercel deploy --prod`. Optional env: `GROQ_API_KEY` (free tier) to use Groq server-side, `DISABLE_POLLINATIONS=1`.

## Docs for judges

The in-app **/method** page has the human-judgment table, architecture diagram, AI disclosure, time-saved report, reliability notes and responsible-AI section. See also [PLAN.md](PLAN.md) and [docs/DEVPOST.md](docs/DEVPOST.md).

## Responsible use

Use your own pitch or the fictional samples. Do not paste other people's personal data or secrets: free model tiers may log prompts. Steelman is a rehearsal tool, not investment advice.

## AI-assisted building

An AI coding assistant helped write code, copy and the demo script. The runtime agent uses only the free models above. Demo narration uses the open-weight Kokoro-82M TTS model.

MIT License.
