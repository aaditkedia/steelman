# Steelman: build plan and submission checklist

**Hackathon:** AI Agents for Founders Challenge — HETIC 2026 (Devpost, online, €1,000)
**Deadline:** Dec 18, 2026. The rules text says **5:00 PM Paris time = 11:00 AM ET**; the Devpost countdown says 11:00 PM CET = 5:00 PM ET. Treat **11:00 AM ET Dec 18** as the real deadline.
**Eligibility:** college students, **teams of 2 to 4** (a solo entry may be ruled ineligible; add a teammate on Devpost before submitting). Proof of enrollment needed for prizes.

## Judging criteria → what we built for each

| Criterion | Weight | Steelman answer |
|---|---|---|
| Business value & time saved | 25% | One concrete task (pitch → meeting-ready prep brief). 230-min manual baseline vs. in-app measured active minutes stored per session; `/api/stats` median. |
| Human judgment by design | 20% | 4 checkpoints: self-guess calibration, per-claim decisions (overrule needs a reason), founder-written answers with locked hints, disagree-with-the-read + sign-off. Agent never writes answers, takes no external action. Targets the Critical Thinking by Design award. |
| Agent design & reliability | 20% | 3-step pipeline, JSON schema validation, retry with error feedback, provider fallback, full rules-engine fallback, verbatim quote verification (hallucinated claims dropped and counted), deterministic red flags, rules cross-check on grades, prompt-injection guard, rate limit. |
| Frugality & accessibility | 15% | Default = open-weight GPT-OSS 20B on Pollinations' free anonymous tier (no key), optional founder's own Groq free key, rules engine works with no model. 3 calls/run. No account needed. MIT license. |
| User experience | 10% | Two sample pitches, stepper with Agent/You labels, autosave, active timer, agent trace, decision log, Markdown/PDF export, view-only share link, keyboard accessible, print styles. |
| Docs & responsible AI | 10% | `/method` page, README, AI disclosure table, time-saved report, responsible-AI section, architecture diagram. |

## Required submission items

- [x] English project page draft → `docs/DEVPOST.md`
- [x] Demo video ≤ 3 min showing a complete run incl. human checkpoints → `/workspace/deploy/submissions/steelman/demo.mp4` (upload to YouTube/Vimeo after approval)
- [ ] Free test access: deployed link (blocked on Vercel auth, see report) — local run instructions in README work
- [ ] Public repo (currently private; make public only after Aadit says yes)
- [x] Architecture diagram → `docs/architecture.svg` (also on /method)
- [x] AI Disclosure Statement, Time-Saved Report, Human Judgment section, Responsible AI section → `docs/DEVPOST.md` + /method
- [ ] Add a teammate (2–4 required)
- [ ] Do one real timed run yourself and put the measured minutes in the Time-Saved Report

## Next improvements (if time)

- PDF deck upload (pdf.js text extraction in the browser)
- Web-grounded fact checks for "cites a source" claims (free search API)
- Voice mock-meeting mode using browser speech recognition
- Cofounder comments on the view-only link
