import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Nav, Link } from '../Router';
import { call, mmss, remember } from '../api';
import { SECTIONS, SECTION_LABEL, EVIDENCE, EVIDENCE_LABEL, coverage, readiness, briefMarkdown, MANUAL_TOTAL, MANUAL_BASELINE,
  type SessionState, type Claim, type Decision, type Question, type Trace, type Flag, type Grade, type Section, type Evidence } from '../shared/agent';

const STEPS: [string, 'Agent' | 'You'][] = [['Read pitch', 'Agent'], ['Review claims', 'You'], ['Ask questions', 'Agent'], ['Answer', 'You'], ['Push back', 'Agent'], ['Sign off', 'You']];
const now = () => new Date().toISOString();

export function Room({ id, k }: { id: string; k: string }) {
  const [s, setS] = useState<SessionState | null>(null); const [role, setRole] = useState<'owner' | 'viewer'>('viewer'); const [viewToken, setViewToken] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(''); const [toast, setToast] = useState(''); const [saving, setSaving] = useState(false);
  const ro = role !== 'owner';
  const lastAct = useRef(Date.now()); const ran = useRef(false);

  useEffect(() => { call<{ role: 'owner' | 'viewer'; state: SessionState; viewToken?: string }>(`/api/session?id=${id}&k=${encodeURIComponent(k)}`, 'GET')
    .then(r => { setS(r.state); setRole(r.role); setViewToken(r.viewToken || ''); if (r.role === 'owner') remember({ id, k, title: r.state.title, savedAt: Date.now() }); }).catch(e => setErr(e.message)); }, [id, k]);

  // autosave (debounced)
  const first = useRef(true);
  useEffect(() => {
    if (!s || ro) return; if (first.current) { first.current = false; return; }
    setSaving(true); const t = setTimeout(() => call('/api/session', 'PUT', { id, k, state: s }).catch(e => setToast('Save failed: ' + e.message)).finally(() => setSaving(false)), 700);
    return () => clearTimeout(t);
  }, [s, id, k, ro]);

  // active-time meter: counts only while the tab is visible and the founder was active in the last 2 minutes
  useEffect(() => {
    const bump = () => { lastAct.current = Date.now(); };
    ['keydown', 'pointerdown', 'scroll', 'pointermove'].forEach(e => addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => setS(p => p && !ro && p.step < 6 && document.visibilityState === 'visible' && (Date.now() - lastAct.current < 120000 || busy) ? { ...p, activeMs: p.activeMs + 1000 } : p), 1000);
    return () => { clearInterval(t); ['keydown', 'pointerdown', 'scroll', 'pointermove'].forEach(e => removeEventListener(e, bump)); };
  }, [ro, busy]);

  const upd = useCallback((f: (p: SessionState) => SessionState) => setS(p => p ? f(p) : p), []);
  const log = (who: 'agent' | 'founder' | 'system', text: string) => (p: SessionState) => ({ ...p, log: [...p.log, { at: now(), who, text }] });

  async function runExtract() {
    if (!s) return; setBusy('Reading your pitch and checking every quote…'); setErr('');
    try {
      const r = await call<{ claims: Claim[]; flags: Flag[]; trace: Trace }>('/api/agent', 'POST', { step: 'extract', pitch: s.pitch, stage: s.stage, sector: s.sector });
      upd(p => log('agent', `Extracted ${r.claims.length} claims and ${r.flags.length} red flags (${r.trace.engine})`)({ ...p, claims: r.claims, flags: r.flags, traces: [...p.traces, r.trace], step: 1 }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  }
  useEffect(() => { if (s && !ro && s.step === 0 && !ran.current) { ran.current = true; runExtract(); } }, [s?.step, ro]); // eslint-disable-line

  async function runQuestions() {
    if (!s) return; setBusy('A partner is reading your reviewed claims…'); setErr('');
    try {
      const r = await call<{ questions: Question[]; trace: Trace }>('/api/agent', 'POST', { step: 'questions', claims: s.claims, stage: s.stage, sector: s.sector });
      upd(p => log('agent', `Asked ${r.questions.length} partner questions (${r.trace.engine})`)({ ...p, questions: r.questions, traces: [...p.traces, r.trace], step: 3 }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  }
  async function runGrade(onlyFollow = false) {
    if (!s) return; setErr('');
    const items = s.questions.filter(q => !q.skipped && q.answer?.trim() && (!onlyFollow || q.followAnswer?.trim()))
      .map(q => ({ id: q.id, question: q.question, strongAnswer: q.strongAnswer, answer: q.answer, follow: onlyFollow ? q.followAnswer : undefined }));
    if (!items.length) return setErr(onlyFollow ? 'Write at least one follow-up answer first.' : 'Answer at least one question first.');
    setBusy(onlyFollow ? 'Re-checking your follow-up answers…' : 'The partner is pushing back on your answers…');
    try {
      const r = await call<{ grades: Record<string, { grade: Grade; check: Grade }>; trace: Trace }>('/api/agent', 'POST', { step: 'grade', items });
      upd(p => log('agent', `Judged ${items.length} answer(s) (${r.trace.engine})`)({ ...p, traces: [...p.traces, r.trace], step: Math.max(p.step, 5),
        questions: p.questions.map(q => r.grades[q.id] ? { ...q, grade: { ...r.grades[q.id].grade, check: r.grades[q.id].check } as Grade & { check: Grade } } : q) }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  }

  if (err && !s) return <><Nav dark /><main className="page narrow"><div className="card"><h2>Could not open this session</h2><p className="err">{err}</p><Link to="/start" className="btn">Start a new one</Link></div></main></>;
  if (!s) return <><Nav dark /><main className="page"><p className="muted">Loading session…</p></main></>;

  const pending = s.claims.filter(c => c.decision === 'pending').length;
  const answered = s.questions.filter(q => q.answer?.trim() && !q.skipped).length;
  const cov = coverage(s.claims);
  const tokens = s.traces.reduce((a, t) => a + t.tokens, 0); const calls = s.traces.reduce((a, t) => a + t.attempts, 0);
  const shareUrl = viewToken ? `${location.origin}/s/${id}?k=${viewToken}` : '';
  const visStep = s.step >= 6 ? 6 : s.step >= 5 ? 5 : s.step >= 3 ? 4 : s.step >= 1 ? 2 : 1;

  return <>
    <Nav dark />
    <main className="page room">
      <header className="roomhead">
        <div><p className="eyebrow dark">{s.stage.toUpperCase()} · {s.sector.toUpperCase()}{ro && ' · VIEW ONLY'}</p><h1 className="display small">{s.title}</h1></div>
        <div className="timer" aria-live="off"><span>Active time</span><b>{mmss(s.activeMs)}</b><small>{saving ? 'Saving…' : ro ? '' : 'Saved'}</small></div>
      </header>
      <ol className="stepper" aria-label="Progress">{STEPS.map(([t, who], i) => <li key={t} className={(i + 1 <= visStep ? 'on' : '') + (i + 1 === visStep ? ' cur' : '')}><small className={'who ' + who.toLowerCase()}>{who}</small>{i + 1}. {t}</li>)}</ol>
      {busy && <div className="working" role="status"><span className="dot" />{busy}<small>Free model first, rules engine if it does not answer.</small></div>}
      {err && <p className="err" role="alert">{err} {s.step === 0 && !ro && <button className="small" onClick={runExtract}>Retry</button>}</p>}
      <div className="grid2 wide">
        <section>
          {s.step >= 1 && s.step < 3 && <ClaimsReview s={s} ro={ro} upd={upd} log={log} pending={pending} cov={cov} onNext={() => { upd(log('founder', `Approved claims review: ${s.claims.filter(c => c.decision !== 'removed').length} kept, ${s.claims.filter(c => c.decision === 'assumption').length} marked as assumptions, ${s.claims.filter(c => c.decision === 'overruled').length} flags overruled`)); upd(p => ({ ...p, step: 2 })); runQuestions(); }} busy={!!busy} />}
          {s.step >= 3 && s.step < 5.5 && <Questions s={s} ro={ro} upd={upd} answered={answered} busy={!!busy}
            onGrade={() => { upd(log('founder', `Submitted ${answered} answers for pushback`)); upd(p => ({ ...p, step: Math.max(p.step, 4) })); runGrade(); }}
            onRegrade={() => runGrade(true)} onSign={() => upd(p => ({ ...p, step: 5.5 }))} />}
          {(s.step >= 5.5) && <SignOff s={s} ro={ro} upd={upd} log={log} shareUrl={shareUrl} setToast={setToast} />}
          {s.step >= 1 && <details className="card pitch"><summary>Your pitch with claims highlighted</summary><Highlighted pitch={s.pitch} claims={s.claims} /></details>}
        </section>
        <aside>
          <div className="card"><h2>Time saved</h2>
            <div className="meter"><div style={{ width: `${Math.min(100, s.activeMs / 60000 / MANUAL_TOTAL * 100)}%` }} /></div>
            <p className="small"><b>{(s.activeMs / 60000).toFixed(1)} min</b> active so far vs. <b>{MANUAL_TOTAL} min</b> doing it by hand (<Link to="/method#time">baseline</Link>).</p>
          </div>
          <div className="card"><h2>Agent trace</h2><p className="small muted">{calls} model call(s) · {tokens.toLocaleString()} tokens · $0</p>
            {s.traces.length === 0 && <p className="small muted">No agent steps yet.</p>}
            <ul className="trace">{s.traces.map((t, i) => <li key={i} className={t.fallback ? 'fb' : ''}><b>{t.step}</b><span>{t.engine}{t.model !== 'deterministic' ? ` · ${t.model}` : ''}</span><span>{(t.ms / 1000).toFixed(1)}s · {t.tokens} tok · {t.attempts} attempt(s)</span>{t.notes.length > 0 && <ul>{t.notes.map((n, j) => <li key={j}>{n}</li>)}</ul>}</li>)}</ul>
          </div>
          <div className="card"><h2>Decision log</h2><ul className="feed">{[...s.log].reverse().map((l, i) => <li key={i} className={l.who}><span className="whotag">{l.who}</span>{l.text}<time>{new Date(l.at).toLocaleTimeString()}</time></li>)}</ul></div>
        </aside>
      </div>
    </main>
    {toast && <div className="toast" onAnimationEnd={() => setToast('')}>{toast}</div>}
  </>;
}

type Upd = (f: (p: SessionState) => SessionState) => void; type Log = (who: 'agent' | 'founder' | 'system', text: string) => (p: SessionState) => SessionState;

function ClaimsReview({ s, ro, upd, log, pending, cov, onNext, busy }: { s: SessionState; ro: boolean; upd: Upd; log: Log; pending: number; cov: ReturnType<typeof coverage>; onNext: () => void; busy: boolean }) {
  const set = (id: string, patch: Partial<Claim>, msg?: string) => upd(p => { const n = { ...p, claims: p.claims.map(c => c.id === id ? { ...c, ...patch } : c) }; return msg ? log('founder', msg)(n) : n; });
  const locked = s.step >= 2 || ro;
  return <>
    <div className="card checkpoint"><p className="eyebrow dark">HUMAN CHECKPOINT 1</p><h2>Review what the agent found</h2>
      <p className="muted">The agent read your pitch like an investor. Each quote below was matched word for word to your text. Decide on every claim: you know your business better than the model does.</p>
      <div className="covgrid">{SECTIONS.map(sec => <span key={sec} className={cov.covered.includes(sec) ? 'have' : 'miss'}>{cov.covered.includes(sec) ? '✓' : '○'} {SECTION_LABEL[sec]}</span>)}</div>
      <p className="small muted">Coverage vs. <a href="https://www.sequoiacap.com/article/writing-a-business-plan/" target="_blank" rel="noreferrer">Sequoia's public business-plan outline</a>. {cov.missing.length ? `Missing: ${cov.missing.map(m => SECTION_LABEL[m]).join(', ')}.` : 'All sections present.'}</p>
    </div>
    {s.flags.length > 0 && <div className="card flags"><h2>Red flags</h2><p className="small muted">Checked by the rules engine, not the model, so they are the same every run.</p>
      {s.flags.map(f => <div key={f.id} className="flag"><b>{f.title}</b><p>{f.detail}</p><small>{f.heuristic}{f.claimIds.length ? ` · claims ${f.claimIds.join(', ')}` : ''}</small></div>)}</div>}
    <ul className="claims">{s.claims.map(c => <ClaimCard key={c.id} c={c} locked={locked} set={set} flagged={s.flags.some(f => f.claimIds.includes(c.id))} />)}</ul>
    {!ro && s.step < 2 && <div className="card sticky"><p>{pending ? `${pending} claim(s) still need your decision.` : 'Every claim has your decision.'}</p>
      <button disabled={!!pending || busy} onClick={onNext}>Approve and send to the partner</button>
      {pending > 0 && <button className="ghost small" onClick={() => upd(p => log('founder', `Confirmed all ${pending} remaining claims at once`)({ ...p, claims: p.claims.map(c => c.decision === 'pending' ? { ...c, decision: 'confirmed' as Decision } : c) }))}>Confirm all remaining</button>}</div>}
  </>;
}

function ClaimCard({ c, locked, set, flagged }: { c: Claim; locked: boolean; set: (id: string, p: Partial<Claim>, m?: string) => void; flagged: boolean }) {
  const [mode, setMode] = useState<'' | 'correct' | 'overrule'>(''); const [txt, setTxt] = useState('');
  const d = (decision: Decision, msg: string, extra: Partial<Claim> = {}) => { set(c.id, { decision, ...extra }, `${c.id}: ${msg}`); setMode(''); setTxt(''); };
  return <li className={`claim ${c.risk} ${c.decision}`}>
    <div className="claimtop"><span className="cid">{c.id}</span><select disabled={locked} aria-label="Section" value={c.section} onChange={e => set(c.id, { section: e.target.value as Section }, `${c.id}: changed section to ${SECTION_LABEL[e.target.value as Section]}`)}>{SECTIONS.map(x => <option key={x} value={x}>{SECTION_LABEL[x]}</option>)}</select>
      <select disabled={locked} aria-label="Evidence" value={c.evidence} onChange={e => set(c.id, { evidence: e.target.value as Evidence }, `${c.id}: changed evidence to ${EVIDENCE_LABEL[e.target.value as Evidence]}`)}>{EVIDENCE.map(x => <option key={x} value={x}>{EVIDENCE_LABEL[x]}</option>)}</select>
      <span className={'pill ' + c.risk}>{c.risk === 'med' ? 'medium' : c.risk} risk{flagged ? ' · flag' : ''}</span>{c.source === 'rules' && <span className="pill">rules</span>}</div>
    <blockquote>“{c.quote}”</blockquote>
    <p className="small muted">Why an investor probes this: {c.why}</p>
    {c.decision !== 'pending' && <p className="decided">Your decision: <b>{c.decision}</b>{c.correction ? ` → “${c.correction}”` : ''}{c.note ? ` · “${c.note}”` : ''}{!locked && <button className="linkish" onClick={() => set(c.id, { decision: 'pending', correction: undefined, note: undefined })}>undo</button>}</p>}
    {!locked && c.decision === 'pending' && !mode && <div className="acts">
      <button className="small" onClick={() => d('confirmed', 'confirmed')}>Confirm</button>
      <button className="ghost small" onClick={() => { setMode('correct'); setTxt(c.quote); }}>Correct it</button>
      <button className="ghost small" onClick={() => d('assumption', 'marked as an unproven assumption')}>It's an assumption</button>
      <button className="ghost small" onClick={() => setMode('overrule')}>Disagree with the agent</button>
      <button className="ghost small danger" onClick={() => d('removed', 'removed (not a real claim)')}>Not a claim</button></div>}
    {mode && <div className="acts col"><label htmlFor={'m' + c.id}>{mode === 'correct' ? 'What is actually true?' : 'Why is the agent wrong here? (required)'}</label>
      <textarea id={'m' + c.id} rows={2} value={txt} onChange={e => setTxt(e.target.value)} />
      <div><button className="small" disabled={txt.trim().length < 5} onClick={() => mode === 'correct' ? d('corrected', `corrected to "${txt.trim()}"`, { correction: txt.trim() }) : d('overruled', `overruled the agent: ${txt.trim()}`, { note: txt.trim() })}>Save</button><button className="ghost small" onClick={() => setMode('')}>Cancel</button></div></div>}
  </li>;
}

function Questions({ s, ro, upd, answered, busy, onGrade, onRegrade, onSign }: { s: SessionState; ro: boolean; upd: Upd; answered: number; busy: boolean; onGrade: () => void; onRegrade: () => void; onSign: () => void }) {
  const setQ = (id: string, patch: Partial<Question>) => upd(p => ({ ...p, questions: p.questions.map(q => q.id === id ? { ...q, ...patch } : q) }));
  const graded = s.step >= 5; const locked = ro || s.step >= 4;
  const need = Math.min(3, s.questions.length);
  return <>
    <div className="card checkpoint"><p className="eyebrow dark">HUMAN CHECKPOINT 2</p><h2>{graded ? 'The partner pushes back' : 'Answer like you are in the room'}</h2>
      <p className="muted">{graded ? 'Each answer was judged by the model and cross-checked by the rules engine. Answer the follow-ups, or disagree with the read and say why.' : 'Write your own answers. Hints unlock after a first draft of 20 words, so your thinking comes first. Skip anything you want to prepare later.'}</p></div>
    <ol className="qs">{s.questions.map(q => <QCard key={q.id} q={q} s={s} locked={locked} graded={graded} ro={ro} setQ={setQ} />)}</ol>
    {!ro && !graded && <div className="card sticky"><p>{answered} of {s.questions.length} answered{answered < need ? ` · answer at least ${need} to continue` : ''}.</p><button disabled={answered < need || busy} onClick={onGrade}>Submit for pushback</button></div>}
    {!ro && graded && s.step < 5.5 && <div className="card sticky"><p>Answered a follow-up? Re-check it, or move on when you are ready.</p>
      <button className="ghost" disabled={busy || !s.questions.some(q => q.followAnswer?.trim())} onClick={onRegrade}>Re-check follow-ups</button><button disabled={busy} onClick={onSign}>Go to sign-off</button></div>}
  </>;
}

function QCard({ q, s, locked, graded, ro, setQ }: { q: Question; s: SessionState; locked: boolean; graded: boolean; ro: boolean; setQ: (id: string, p: Partial<Question>) => void }) {
  const words = (q.answer || '').trim().split(/\s+/).filter(Boolean).length; const [showHint, setShowHint] = useState(false); const [dis, setDis] = useState(false);
  const g = q.grade as (Grade & { check?: Grade }) | undefined; const differs = g?.check && g.source === 'model' && g.check.verdict !== g.verdict;
  return <li className={'q card ' + q.severity}>
    <div className="claimtop"><span className="pill">{q.lens}</span><span className={'pill ' + q.severity}>{q.severity === 'med' ? 'medium' : q.severity}</span>{q.source === 'rules' && <span className="pill">rules</span>}{q.claimIds.map(c => <span key={c} className="cid">{c}</span>)}</div>
    <h3>{q.question}</h3>
    <p className="small muted">Why partners ask: {q.why}</p>
    {q.claimIds.map(id => { const c = s.claims.find(x => x.id === id); return c ? <blockquote key={id} className="small">{id}: “{c.correction || c.quote}”</blockquote> : null; })}
    {q.skipped ? <p className="decided">Skipped. Prepare this one before the meeting.{!locked && <button className="linkish" onClick={() => setQ(q.id, { skipped: false })}>undo</button>}</p> : <>
      <label htmlFor={'a' + q.id}>Your answer</label>
      <textarea id={'a' + q.id} rows={4} readOnly={locked} value={q.answer || ''} onChange={e => setQ(q.id, { answer: e.target.value })} placeholder="Answer as you would out loud: 3 to 5 sentences." />
      {!locked && <div className="acts"><button className="ghost small" disabled={words < 20} onClick={() => setShowHint(!showHint)}>{words < 20 ? `Hint unlocks at 20 words (${words})` : showHint ? 'Hide hint' : 'What a strong answer includes'}</button><button className="ghost small" onClick={() => setQ(q.id, { skipped: true })}>Skip for now</button></div>}
      {(showHint || graded) && <ul className="hint">{q.strongAnswer.map((h, i) => <li key={i}>{h}</li>)}</ul>}
    </>}
    {g && <div className={'verdict ' + g.verdict}>
      <p><b>Partner's read: {g.verdict}</b> <small>({g.source === 'model' ? 'model' : 'rules engine'})</small></p>
      {g.has.length > 0 && <p className="small">Works: {g.has.join(' · ')}</p>}
      {g.missing.length > 0 && <p className="small">Gaps: {g.missing.join(' · ')}</p>}
      {g.reasoning && <p className="small muted">{g.reasoning}</p>}
      {differs && <p className="small second">Second opinion (rules engine): <b>{g.check!.verdict}</b>. {g.check!.missing.slice(0, 2).join(' ')} You decide which is right.</p>}
      <p className="follow"><b>{g.followUp}</b></p>
      {!ro && <><label htmlFor={'f' + q.id}>Your follow-up answer (optional)</label><textarea id={'f' + q.id} rows={2} value={q.followAnswer || ''} onChange={e => setQ(q.id, { followAnswer: e.target.value })} /></>}
      {!ro && (dis || q.rebuttal) ? <><label htmlFor={'r' + q.id}>Why the read is wrong</label><textarea id={'r' + q.id} rows={2} value={q.rebuttal || ''} onChange={e => setQ(q.id, { rebuttal: e.target.value })} /></> : !ro && <button className="linkish" onClick={() => setDis(true)}>I disagree with this read</button>}
    </div>}
  </li>;
}

function SignOff({ s, ro, upd, log, shareUrl, setToast }: { s: SessionState; ro: boolean; upd: Upd; log: Log; shareUrl: string; setToast: (t: string) => void }) {
  const r = readiness(s); const [name, setName] = useState(s.signedBy || ''); const [ok, setOk] = useState(false);
  const md = useMemo(() => briefMarkdown(s), [s]);
  const gap = s.selfScore != null ? s.selfScore - r.score : null;
  const asm = s.claims.filter(c => c.decision === 'assumption'); const open = s.questions.filter(q => q.skipped || !q.answer || q.grade?.verdict === 'dodged');
  const dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = `${s.title.replace(/\W+/g, '-')}-investor-prep.md`; a.click(); };
  return <div className="card signoff">
    <p className="eyebrow dark">{s.step >= 6 ? 'SIGNED OFF' : 'HUMAN CHECKPOINT 3'}</p><h2>{s.step >= 6 ? 'Your investor prep brief' : 'Review and sign off your brief'}</h2>
    <div className="scorebox"><div className="score"><b>{r.score}</b><span>readiness / 100</span></div>
      <div className="parts"><p>Claims with proof <b>{r.parts.evidence}%</b></p><p>Outline coverage <b>{r.parts.coverage}%</b></p><p>Answer strength <b>{r.parts.answers}%</b></p>
        <p className="small muted">Formula: 30% evidence + 25% coverage + 45% answers. Computed from your reviewed data, not by the model.</p></div>
      {gap != null && <div className="calib-out"><span>Your guess</span><b>{s.selfScore}</b><small>{Math.abs(gap) <= 10 ? 'Well calibrated.' : gap > 0 ? `You were ${gap} points more confident than the evidence supports.` : `You undersold yourself by ${-gap} points.`}</small></div>}</div>
    <div className="grid2"><div><h3>Before the meeting, test</h3><ul>{asm.length ? asm.map(c => <li key={c.id}>{c.correction || c.quote}</li>) : <li className="muted">No assumptions marked.</li>}</ul></div>
      <div><h3>Still open</h3><ul>{open.length ? open.map(q => <li key={q.id}>{q.question}</li>) : <li className="muted">Every question has a solid answer.</li>}</ul></div></div>
    <details><summary>Preview the full brief (Markdown)</summary><pre className="md">{md}</pre></details>
    {s.step < 6 && !ro && <div className="signrow">
      <label htmlFor="sn">Your name</label><input id="sn" value={name} onChange={e => setName(e.target.value)} maxLength={80} />
      <label className="check"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /> I reviewed every claim and answer. The answers are my own, and I will check the assumptions before the meeting.</label>
      <button disabled={!ok || name.trim().length < 2} onClick={() => upd(p => log('founder', `Signed off the brief as ${name.trim()} (readiness ${r.score}/100)`)({ ...p, step: 6, signedBy: name.trim(), finishedAt: new Date().toISOString() }))}>Sign off</button>
      <button className="ghost" onClick={() => upd(p => ({ ...p, step: 5 }))}>Back to answers</button></div>}
    {s.step >= 6 && <div className="acts"><button onClick={dl}>Download brief (.md)</button><button className="ghost" onClick={() => print()}>Print / save PDF</button>
      {shareUrl && <button className="ghost" onClick={() => { navigator.clipboard?.writeText(shareUrl); setToast('View-only link copied. Send it to a cofounder or mentor.'); }}>Copy view-only link</button>}
      <p className="small muted">Done in {(s.activeMs / 60000).toFixed(1)} active minutes vs. a {MANUAL_TOTAL}-minute manual baseline ({MANUAL_BASELINE.length} tasks).</p></div>}
  </div>;
}

function Highlighted({ pitch, claims }: { pitch: string; claims: Claim[] }) {
  const parts = useMemo(() => {
    let out: (string | { t: string; c: Claim })[] = [pitch];
    for (const c of claims) {
      out = out.flatMap(seg => { if (typeof seg !== 'string') return [seg]; const i = seg.indexOf(c.quote); if (i < 0) return [seg]; return [seg.slice(0, i), { t: c.quote, c }, seg.slice(i + c.quote.length)]; });
    }
    return out;
  }, [pitch, claims]);
  return <p className="hl">{parts.map((p, i) => typeof p === 'string' ? <span key={i}>{p}</span> : <mark key={i} className={p.c.risk} title={`${p.c.id} · ${SECTION_LABEL[p.c.section]} · ${p.c.decision}`}>{p.t}<sup>{p.c.id}</sup></mark>)}</p>;
}
