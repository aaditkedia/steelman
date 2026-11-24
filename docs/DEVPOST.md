# Devpost draft: Steelman

**Name:** Steelman
**Tagline:** The skeptical VC partner you rehearse with before the real one. It asks the hard questions. You decide.
**Links:** Live app: https://steelman-agent-opal.vercel.app · Repo: https://github.com/aaditkedia/steelman · Video: _[YouTube link after approval]_

## Inspiration
I'm a Purdue AI student who wants to work in venture, and I run Offsite, a platform for finding founders. I keep seeing the same pattern: first-time founders find the holes in their pitch in the meeting itself, when a partner asks "how did you size that market?" and there is no good answer. Prep takes hours, and most student founders have nobody to play the skeptic. The AI tools that exist score your deck and then rewrite it. That makes it worse, because you walk in with words that are not yours. We wanted an agent that does the tedious checking and keeps the thinking with the founder.

## What it does
Steelman automates one founder task: getting a pitch ready for a first investor meeting.
1. **Checkpoint zero:** the founder guesses their own readiness score before anything runs.
2. **Agent reads the pitch:** it extracts 6–14 investor-relevant claims, labels each by section (following Sequoia's public pitch outline), evidence type (measured, cited, asserted, forecast) and risk. Every quote is checked word for word against the pitch, so the agent cannot invent a claim. A rules engine adds fixed red flags: "no competitors", top-down TAM, vanity traction, growth rate without the base, aggressive forecasts, AI-wrapper defensibility.
3. **Human checkpoint 1:** the founder decides on every claim: confirm, correct, mark as an assumption, overrule the agent (a reason is required), or remove it. Nothing moves on while a claim is pending.
4. **Agent asks like a partner:** 6–8 hard questions, each tied to the claims behind it, why partners ask it, and what a strong answer contains. Founder decisions are respected: overruled points are not re-asked, and assumptions get probed on how they will be tested.
5. **Human checkpoint 2:** the founder answers in their own words. Hints stay locked until a 20-word first draft. The agent never drafts answers.
6. **Agent pushes back:** each answer is read as strong, partial or dodged, with gaps and a sharper follow-up. A rules engine gives a second opinion, and both are shown when they disagree.
7. **Human checkpoint 3:** the founder answers follow-ups or disagrees with the read, sees a readiness score computed with a public formula next to their own guess, and signs off. They get a prep brief, an assumptions ledger, a decision log, and a view-only link for a cofounder or mentor.

## How we built it
React 19 + TypeScript + Vite on Vercel serverless functions, with Neon Postgres + Drizzle for sessions. The agent is three steps (extract, questions, pushback) behind a free-model router: the founder's own Groq free-tier key if they add one (Llama 3.3 70B), otherwise the open-weight GPT-OSS 20B on Pollinations' free anonymous tier (no key), otherwise a deterministic TypeScript rules engine. Every model reply is validated against a schema; on failure the agent retries once with the exact error, then moves to the next provider, then falls back to rules. The founder's pitch is passed as untrusted data, with a prompt-injection guard. An in-app agent trace shows engine, model, latency, tokens and attempts for every step. An active-time meter (visible tab plus recent input) measures time from paste to sign-off and stores it per session.

## Architecture
![architecture](docs/architecture.svg) _(upload docs/architecture.svg or the gallery image)_

## AI Disclosure Statement
| Model / tool | Role in the agent | Plan | Estimate per run |
|---|---|---|---|
| GPT-OSS 20B (open-weight) via Pollinations text API | Default model: claim extraction, partner questions, answer pushback | Free anonymous tier, no key | 3 calls (up to 6 with retries), ≈4,000–9,000 tokens total |
| Llama 3.3 70B via Groq | Optional, only with the founder's own key | Groq free tier | same 3 calls |
| Rules engine (our code) | Quote verification, red flags, coverage, grade cross-check, readiness score, full fallback | No model | every step |
| Neon Postgres, Vercel | Storage and hosting | Free tiers | n/a |
| AI coding assistant | Helped write code, UI copy, docs and the demo script during the build | Build time only | n/a |
| Kokoro-82M (open-weight TTS) | Demo video narration | Open-weight, run locally | video only |
No paid credits, paid plans or premium subscriptions are used at runtime.

## Time-Saved Report
**Task:** turn a pitch into a meeting-ready prep doc: claims and proof gaps, expected questions, rehearsed answers, assumptions to test.

| Before (manual) | Minutes |
|---|---|
| Re-read the deck and list every claim an investor could challenge | 40 |
| Check which claims have proof and find the sources | 45 |
| Write the hardest investor questions you expect | 45 |
| Draft and rehearse answers with a cofounder or mentor | 60 |
| Turn it into a Q&A prep doc and assumption list | 40 |
| **Total** | **230** |

**After (Steelman):** _[fill in from your own timed run: the session shows active minutes; the /api/stats median across finished sessions is shown on the landing page]_. The manual times are our estimate from preparing student pitches, not a study. The after-time is measured by the app. Founders still spend real time writing answers. That is the point: the agent removes the busywork, not the thinking.

## Human Judgment
| The agent does | The founder decides | Why |
|---|---|---|
| Extracts claims, labels section, evidence and risk | Confirms, corrects, marks assumption, overrules with a reason, or removes every claim | Only the founder knows what is true about the business |
| Writes the hardest partner questions | Answers in their own words; hints unlock after a first draft | Rehearsing your own reasoning is the goal |
| Judges answers, asks follow-ups, with a rules second opinion | Answers follow-ups or disagrees with the read, and says why | The model can be wrong; disagreement is logged |
| Computes readiness with a public formula | Compares it with their own guess and signs off | Calibration: the gap between confidence and evidence is the lesson |
The agent takes no external action. It sends nothing and contacts no one.

## Responsible AI
- **Data:** only what the founder pastes. Sample pitches are fictional. We ask users not to paste third-party personal data.
- **Privacy:** no accounts, no tracking. Sessions are stored behind random edit and view tokens and can be deleted. Optional Groq keys stay in the browser. Free model tiers may log prompts, so users should not paste secrets.
- **Limitations:** the agent does not browse the web or fact-check outside sources; "cites a source" means the pitch names one. Small free models can mislabel or miss a claim, which is why every claim needs a founder decision. Free-tier rate limits can trigger the rules-engine fallback, which is clearly labeled.
- **Bias:** the questions reflect a US seed-stage venture lens (bottom-up sizing, retention, unit economics), which fits some businesses (e.g. bootstrapped or non-venture companies) less well. The score measures preparation, not business quality.
- **Not advice:** a rehearsal tool, not investment, legal or financial advice.

## Challenges we ran into
- Free models sometimes paraphrase quotes. We added verbatim verification and drop anything not found in the pitch, with the count shown in the trace.
- The anonymous free tier has a per-IP rate limit. The router reads the retry-after time, waits when it fits the time budget, and otherwise falls back to rules instead of failing.
- Designing for critical thinking meant removing features: no "rewrite my answer" button, hints locked behind a draft.

## Accomplishments we're proud of
- A complete run costs $0 and works even with no model available.
- Four human checkpoints that change what the agent does next, not just "approve" buttons.
- Calibration: founders see how far their confidence was from their evidence.

## What we learned
Small open-weight models are good enough when the workflow does the heavy lifting: narrow steps, strict schemas, verification and a deterministic backstop. And the most useful thing an agent can do for a founder is often to ask, not answer.

## What's next
PDF deck upload, web-grounded checks for cited sources, a voice mock-meeting mode, and cofounder comments on the shared brief. We also want to test it with founders through Purdue's startup programs.

## Built with
react, typescript, vite, vercel, neon, postgresql, drizzle, node.js, gpt-oss, pollinations, groq, llama, vitest, kokoro
