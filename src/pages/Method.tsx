import { useEffect, useState } from 'react';
import { Nav, Link } from '../Router';
import { MANUAL_BASELINE, MANUAL_TOTAL, HEURISTICS } from '../shared/agent';
export function Method() {
  const [st, setSt] = useState<any>(null);
  useEffect(() => { fetch('/api/stats').then(r => r.json()).then(setSt).catch(() => {}); }, []);
  useEffect(() => { if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); }, []);
  return <><Nav dark /><main className="page narrow doc">
    <p className="eyebrow dark">METHOD · FOR JUDGES AND FOUNDERS</p>
    <h1 className="display small">How Steelman works, and what it will not do</h1>
    <p>Steelman automates one step of fundraising: <b>getting a pitch ready for a first investor meeting</b>. It does the tedious checking and the skeptical questioning. It never decides for you and never writes your answers.</p>
    <h2 id="human">Human judgment</h2>
    <table><thead><tr><th>The agent does</th><th>The founder decides</th><th>Why</th></tr></thead><tbody>
      <tr><td>Extracts claims and labels section, evidence and risk</td><td>Confirms, corrects, marks as assumption, overrules (with a reason) or removes every claim. Nothing continues while any claim is pending.</td><td>Only the founder knows what is true about the business.</td></tr>
      <tr><td>Writes the hardest partner questions</td><td>Answers in their own words. Hints unlock only after a 20-word first draft.</td><td>Rehearsing your own reasoning is the point. Borrowed words fall apart in the room.</td></tr>
      <tr><td>Judges answers and asks a sharper follow-up, with a rules-engine second opinion</td><td>Answers the follow-up or disagrees with the read and says why.</td><td>The model can be wrong. Disagreement is logged, not hidden.</td></tr>
      <tr><td>Computes a readiness score with a public formula</td><td>Compares it with their own guess, then signs off the brief.</td><td>Calibration: the gap between confidence and evidence is the lesson.</td></tr>
    </tbody></table>
    <p>The agent takes no external action: it sends no emails and contacts no investors. The only output is a brief the founder signs.</p>
    <h2>Architecture</h2>
    <img src="/arch.svg" alt="Architecture: founder checkpoints in the browser, three agent steps on Vercel, a rules engine, a free-model router and Neon Postgres" className="arch" />
    <h2 id="ai">AI disclosure</h2>
    <table><thead><tr><th>Model / tool</th><th>Role</th><th>Plan</th><th>Use per run</th></tr></thead><tbody>
      <tr><td>GPT-OSS 20B (open-weight) via Pollinations text API</td><td>Default model for all three agent steps</td><td>Free anonymous tier, no key</td><td rowSpan={2}>3 calls on a normal run (extract, questions, pushback), up to 6 with validation retries, plus 1 per follow-up re-check. About 4,000 to 9,000 tokens in total.</td></tr>
      <tr><td>Llama 3.3 70B via Groq</td><td>Optional, only if the founder pastes their own key</td><td>Groq free tier</td></tr>
      <tr><td>Rules engine (our TypeScript)</td><td>Quote verification, red flags, coverage, cross-checks, scoring, full fallback</td><td>No model</td><td>Every step</td></tr>
      <tr><td>Neon Postgres, Vercel</td><td>Session storage and hosting</td><td>Free tiers</td><td>2 to 20 writes</td></tr>
      <tr><td>AI coding assistant</td><td>Helped write code, copy and the demo voiceover script during the build</td><td>Build time only, not runtime</td><td>n/a</td></tr>
      <tr><td>Kokoro-82M (open-weight TTS)</td><td>Demo video narration</td><td>Open-weight, local</td><td>Video only</td></tr>
    </tbody></table>
    <p className="small muted">The agent trace in every session shows the exact engine, model, latency, tokens and attempts for each step.</p>
    <h2 id="time">Time-saved report</h2>
    <p><b>Task:</b> turning a pitch into a meeting-ready prep doc (claims, proof gaps, expected questions, rehearsed answers, assumptions to test).</p>
    <table><thead><tr><th>Manual step</th><th>Estimate</th></tr></thead><tbody>{MANUAL_BASELINE.map(b => <tr key={b.task}><td>{b.task}</td><td>{b.min} min</td></tr>)}<tr><td><b>Total, by hand</b></td><td><b>{MANUAL_TOTAL} min</b></td></tr></tbody></table>
    <p>The manual times are our estimate from preparing student pitches, not a study. The Steelman time is measured: the app counts active minutes (visible tab, recent input) from paste to sign-off and stores it per session.{st?.finished ? ` Right now the median across ${st.finished} finished sessions is ${st.medianMinutes} minutes, using ${st.avgCalls} model calls on average.` : ''} Founders still spend real time answering questions. That is deliberate: Steelman removes the busywork, not the thinking.</p>
    <h2 id="reliability">Reliability and errors</h2>
    <ul><li>Every model reply is parsed and validated against a schema. If it fails, the agent retries once with the exact error, then tries the next free provider, then falls back to the rules engine. The run never dead-ends.</li>
      <li>Claims whose quote cannot be found word for word in the pitch are dropped and counted in the trace, so hallucinated claims never reach the founder.</li>
      <li>Red flags come from fixed heuristics, so they are reproducible: {HEURISTICS.map(h => h.title).join(', ')}.</li>
      <li>Answer grades are cross-checked by rules. When the model and rules disagree strongly, both are shown.</li>
      <li>The pitch is passed as untrusted data, and the system prompt tells the model to ignore instructions inside it.</li></ul>
    <h2 id="responsible">Responsible AI</h2>
    <ul><li><b>Data:</b> only what the founder pastes. Samples are fictional. We ask founders not to paste third-party personal data.</li>
      <li><b>Privacy:</b> sessions live in Neon Postgres behind random edit and view tokens. No accounts, no tracking. Optional Groq keys stay in the browser and are never stored server-side. Pitch text is sent to the selected free model provider, and free tiers may log prompts, so do not paste secrets.</li>
      <li><b>Limits:</b> the agent does not browse the web or verify facts against outside sources. "Cites a source" means the pitch names one, not that it is correct. Small free models can mislabel a section or miss a claim, which is why the founder reviews each one.</li>
      <li><b>Bias:</b> questions reflect a US seed-stage venture lens (bottom-up market size, retention, unit economics). That lens fits some founders and businesses better than others, such as bootstrapped or non-venture companies. The readiness score measures preparation, not whether the business is good.</li>
      <li><b>Not advice:</b> Steelman is a rehearsal tool, not investment, legal or financial advice.</li></ul>
    <p><Link to="/start" className="btn">Try it</Link></p>
  </main></>;
}
