import { useState } from 'react';
import { Nav, go } from '../Router';
import { call, remember, groqKey } from '../api';
import { SAMPLES } from '../shared/samples';
import type { SessionState } from '../shared/agent';

export function Start() {
  const [title, setTitle] = useState(''); const [stage, setStage] = useState('Pre-seed'); const [sector, setSector] = useState('');
  const [pitch, setPitch] = useState(''); const [self, setSelf] = useState(50); const [selfSet, setSelfSet] = useState(false);
  const [key, setKey] = useState(groqKey()); const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const fill = (i: number) => { const s = SAMPLES[i]; setTitle(s.title); setStage(s.stage); setSector(s.sector); setPitch(s.pitch); };
  async function start(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (pitch.trim().length < 200) return setErr('Paste at least a paragraph of your pitch (200+ characters).');
    if (!selfSet) return setErr('Set your own readiness guess first. You will compare it with the result at the end.');
    setBusy(true);
    const now = new Date().toISOString();
    const state: SessionState = { title: title.trim() || 'My startup', stage, sector: sector.trim() || 'Startup', pitch: pitch.trim(), selfScore: self, step: 0, claims: [], flags: [], questions: [], traces: [],
      log: [{ at: now, who: 'founder', text: `Started a session and guessed readiness at ${self}/100` }], startedAt: now, activeMs: 0 };
    try { const r = await call<{ id: string; editToken: string }>('/api/session', 'POST', { state }); remember({ id: r.id, k: r.editToken, title: state.title, savedAt: Date.now() }); go(`/s/${r.id}?k=${r.editToken}`); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return <>
    <Nav dark />
    <main className="page narrow">
      <p className="eyebrow dark">NEW PREP SESSION</p>
      <h1 className="display small">Paste the pitch you are about to give.</h1>
      <p className="muted">Deck text, a one-pager or your investor email all work. Use your own material or a sample. Please do not paste other people's personal data.</p>
      <div className="samples">Try a sample: {SAMPLES.map((s, i) => <button type="button" key={s.title} className="ghost small" onClick={() => fill(i)}>{s.title} · {s.stage}</button>)}</div>
      <form onSubmit={start} className="card">
        <div className="row3">
          <div><label htmlFor="t">Company</label><input id="t" value={title} onChange={e => setTitle(e.target.value)} placeholder="Acme" maxLength={120} /></div>
          <div><label htmlFor="st">Stage</label><select id="st" value={stage} onChange={e => setStage(e.target.value)}>{['Pre-seed', 'Seed', 'Series A', 'Accelerator application'].map(s => <option key={s}>{s}</option>)}</select></div>
          <div><label htmlFor="se">Sector</label><input id="se" value={sector} onChange={e => setSector(e.target.value)} placeholder="B2B SaaS" maxLength={60} /></div>
        </div>
        <label htmlFor="p">Your pitch</label>
        <textarea id="p" rows={13} value={pitch} onChange={e => setPitch(e.target.value)} maxLength={12000} placeholder="We help ... Today we have ... We are raising ..." />
        <p className="small muted right">{pitch.length.toLocaleString()} / 12,000</p>
        <fieldset className="calib">
          <legend>Checkpoint zero: before the agent reads it, how investor-ready do you think this pitch is?</legend>
          <div className="slider"><input type="range" min={0} max={100} value={self} aria-label="Your readiness guess" onChange={e => { setSelf(+e.target.value); setSelfSet(true); }} /><b>{selfSet ? self : '–'}</b></div>
          <p className="small muted">You will see your guess next to the measured score at the end. The gap is often the most useful number.</p>
        </fieldset>
        <button type="button" className="linkish" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide' : 'Optional:'} model settings</button>
        {showKey && <div className="keybox">
          <p className="small">By default Steelman uses the open-weight GPT-OSS 20B model on Pollinations' free anonymous tier (no key). You can paste a free Groq key (<a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com</a>) to use Llama 3.3 70B. It stays in this browser and is sent only with agent requests, never stored on our server.</p>
          <div className="row2"><input type="password" value={key} onChange={e => setKey(e.target.value.trim())} placeholder="gsk_..." aria-label="Groq API key" /><button type="button" className="ghost small" onClick={() => { key ? localStorage.setItem('sm_groq', key) : localStorage.removeItem('sm_groq'); setShowKey(false); }}>{key ? 'Save key' : 'Clear key'}</button></div>
        </div>}
        {err && <p className="err" role="alert">{err}</p>}
        <button disabled={busy}>{busy ? 'Opening session…' : 'Hand it to the partner'}</button>
      </form>
    </main>
  </>;
}
