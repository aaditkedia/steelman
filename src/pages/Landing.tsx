import { useEffect, useState } from 'react';
import { Link, Nav } from '../Router';
import { MANUAL_TOTAL } from '../shared/agent';
const RIBBON = ['Claim extraction', 'Verbatim source checks', 'Red-flag heuristics', 'Partner questions', 'Answer pushback', 'Assumption ledger', 'Founder sign-off', 'Free open-weight models'];
type Stats = { runs: number; finished: number; medianMinutes: number; avgTokens: number; avgCalls: number };
export function Landing() {
  const [st, setSt] = useState<Stats | null>(null);
  useEffect(() => { fetch('/api/stats').then(r => r.json()).then(setSt).catch(() => {}); }, []);
  return <>
    <header className="hero">
      <Nav />
      <div className="hero-inner">
        <p className="eyebrow">STEELMAN · INVESTOR PREP AGENT</p>
        <h1 className="display">Rehearse with the skeptic.<br /><em>Walk in ready.</em></h1>
        <div className="rule" />
        <p className="lede">Paste your pitch. Steelman reads it like a seed partner: it pulls out every claim, checks what is proven, and asks the questions that sink first meetings. It never writes your answers. You review, answer, push back and sign off.</p>
        <div className="cta"><Link to="/start" className="btn light">Start a prep session</Link><Link to="/method" className="btn outline">See the method</Link></div>
        <p className="eyebrow sm">FREE · NO ACCOUNT · RUNS ON OPEN-WEIGHT MODELS</p>
      </div>
      <div className="ribbon" aria-hidden="true"><div className="track">{[...RIBBON, ...RIBBON, ...RIBBON].map((r, i) => <span key={i}>{r}<b>✦</b></span>)}</div></div>
    </header>
    <main>
      <section className="land split">
        <div>
          <p className="eyebrow dark">THE PROBLEM</p>
          <h2 className="display small">Founders find the holes in their pitch <em>in the meeting.</em></h2>
          <p className="muted big">Getting ready for investors means re-reading the deck, finding which claims have proof, guessing the hard questions and rehearsing answers with someone honest. That takes about {Math.round(MANUAL_TOTAL / 60 * 10) / 10} hours, and most first-time founders have nobody to play the skeptic.</p>
          <p className="muted big">AI tools that rewrite your deck make it worse: you walk in with words that are not yours. Steelman does the tedious part and leaves the thinking to you.</p>
        </div>
        <img src="/hero-memo.webp" alt="A pitch memo with claims circled in red ink and question marks in the margin" className="photo" />
      </section>
      <section className="land">
        <p className="eyebrow dark center">SIX STEPS · THREE ARE YOURS</p>
        <div className="steps six">
          {[['01', 'Agent', 'Reads your pitch', 'Extracts 6–14 investor-relevant claims. Every quote is checked word for word against your text, so nothing is invented.'],
            ['02', 'You', 'Review every claim', 'Confirm, correct, mark as an assumption, or overrule a flag with a reason. Nothing moves on until each claim has your decision.'],
            ['03', 'Agent', 'Asks like a partner', 'Writes the 6–8 hardest questions, each tied to the claims behind it and the reason partners ask it.'],
            ['04', 'You', 'Answer in your words', 'Hints stay locked until you write a first draft. The agent will not draft answers for you.'],
            ['05', 'Agent', 'Pushes back', 'Judges each answer as strong, partial or dodged, with a second opinion from a rules engine and a sharper follow-up.'],
            ['06', 'You', 'Sign off', 'You get a prep brief, an assumptions ledger and a share link for a cofounder or mentor. Only your approved content goes in.']]
            .map(([n, who, t, d]) => <article key={n}><span className="num">{n}</span><span className={'who ' + who.toLowerCase()}>{who}</span><h3>{t}</h3><p>{d}</p></article>)}
        </div>
      </section>
      <section className="dark-band">
        <div className="land stats4">
          <div><b>{MANUAL_TOTAL} min</b><span>manual prep baseline</span></div>
          <div><b>{st && st.finished ? `${st.medianMinutes} min` : '≈ 15 min'}</b><span>{st && st.finished ? `median measured, ${st.finished} runs` : 'typical session'}</span></div>
          <div><b>{st && st.finished ? st.avgCalls : '3–5'}</b><span>model calls per run</span></div>
          <div><b>$0</b><span>runtime cost</span></div>
        </div>
      </section>
      <section className="land why">
        <p className="eyebrow dark">EQUAL ACCESS BY DESIGN</p>
        <h2 className="display small">Built to run free, for any founder.</h2>
        <p>Steelman runs on the open-weight GPT-OSS 20B model through Pollinations' free anonymous tier, with no key. Paste your own free Groq key to use Llama 3.3 70B instead. If no model answers, a transparent rules engine still runs the whole flow. Every step shows which engine ran, how long it took and how many tokens it used.</p>
        <Link to="/start" className="btn">Prep for your next meeting</Link>
      </section>
    </main>
    <footer className="foot">Steelman · Built for the AI Agents for Founders Challenge, HETIC 2026 · Not investment advice · Use synthetic or your own data</footer>
  </>;
}
