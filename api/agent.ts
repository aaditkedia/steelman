import { handler, fail, limit } from './_lib/http.js';
import { llmJSON } from './_lib/llm.js';
import { rulesExtract, sanitizeClaims, runHeuristics, coverage, rulesQuestions, sanitizeQuestions, rulesGrade, sanitizeGrade, clip, SECTIONS, SECTION_LABEL,
  type Claim, type Question, type Trace, type Grade } from '../src/shared/agent.js';

const trace = (step: string, t0: number, r: { engine: string; model: string; tokens: number; attempts: number; notes: string[] }, fallback: boolean, extra: string[] = []): Trace =>
  ({ step, engine: r.engine, model: r.model, ms: Date.now() - t0, tokens: r.tokens, attempts: r.attempts, fallback, notes: [...r.notes, ...extra], at: new Date().toISOString() });

async function extract(pitch: string, stage: string, sector: string, groqKey?: string) {
  const t0 = Date.now();
  const r = await llmJSON<{ claims: unknown[] }>(
    `You are Steelman, a skeptical seed-stage venture analyst. From the founder's pitch, extract the 6 to 14 claims an investor is most likely to probe.
Rules: each "quote" MUST be copied word for word from the pitch (one sentence or clause). Do not rewrite, improve or invent anything.
JSON: {"claims":[{"quote":string,"section":one of ${JSON.stringify(SECTIONS)},"evidence":"measured"|"cited"|"asserted"|"projection","risk":"low"|"med"|"high","why":"one short sentence on why an investor would probe it"}]}
evidence: measured = the founder's own numbers about the past; cited = names an outside source; asserted = stated with no proof; projection = about the future.`,
    { stage, sector, pitch }, x => {
      const n = Array.isArray(x?.claims) ? x.claims.length : 0; if (n < 3) return 'need at least 3 claims';
      const ok = sanitizeClaims(x, pitch).claims.length; return ok >= Math.min(3, n) ? null : `only ${ok} of ${n} quotes appear verbatim in the pitch; copy exact sentences`;
    }, { groqKey });
  let claims: Claim[]; let fallback = false; const extra: string[] = [];
  if (r.data) { const s = sanitizeClaims(r.data, pitch); claims = s.claims; if (s.dropped) extra.push(`Dropped ${s.dropped} claim(s) whose quote was not found word-for-word in the pitch`); }
  else { claims = rulesExtract(pitch); fallback = true; }
  const flags = runHeuristics(pitch, claims);
  for (const f of flags) for (const id of f.claimIds) { const c = claims.find(x => x.id === id); if (c && c.risk !== 'high') { c.risk = 'high'; } }
  extra.push(`${flags.length} heuristic red flag(s) checked by rules engine`, `${claims.length} claims, all quotes verified against the pitch`);
  return { claims, flags, trace: trace('Extract claims', t0, r, fallback, extra) };
}

async function questions(claims: Claim[], stage: string, sector: string, groqKey?: string) {
  const t0 = Date.now();
  const live = claims.filter(c => c.decision !== 'removed');
  const flagsTxt = runHeuristics(live.map(c => c.correction || c.quote).join(' '), live).map(f => f.title);
  const missing = coverage(claims).missing.map(m => SECTION_LABEL[m]);
  const r = await llmJSON<{ questions: unknown[] }>(
    `You are a partner at a seed fund preparing for Monday's partner meeting. Write the 6 or 7 hardest questions you would ask this founder.
Use the founder-reviewed claims: "confirmed" = founder stands by it; "corrected" = use the correction; "assumption" = founder admits it is unproven, so probe how they will test it; "overruled" = founder disagreed with a flag and gave a note, so do not repeat that objection unless the note is weak.
Also probe missing sections. Do NOT answer the questions or rewrite the pitch.
JSON: {"questions":[{"question":string ending with ?,"claimIds":[ids it is based on, or [] for a missing section],"why":"why a partner asks this, one or two sentences","strongAnswer":["2 to 4 things a strong answer contains"],"severity":"high"|"med"|"low","lens":"market"|"traction"|"team"|"moat"|"economics"|"risk"}]}`,
    { stage, sector, claims: live.map(c => ({ id: c.id, section: c.section, evidence: c.evidence, quote: c.correction || c.quote, founderDecision: c.decision, founderNote: c.note })), redFlags: flagsTxt, missingSections: missing },
    x => sanitizeQuestions(x, claims).length >= 4 ? null : 'need at least 4 valid questions, each ending with ? and with a non-empty strongAnswer list', { groqKey });
  let qs: Question[] = r.data ? sanitizeQuestions(r.data, claims) : [];
  const extra: string[] = [];
  const rules = rulesQuestions(claims, runHeuristics(live.map(c => c.quote).join(' '), live));
  if (qs.length < 4) { qs = rules; } else {
    // reliability: make sure a high-severity gap the rules engine sees is not silently missing
    const add = rules.filter(q => q.severity === 'high' && q.claimIds.length === 0 && !qs.some(m => m.lens === q.lens)).slice(0, 1);
    if (add.length) extra.push(`Rules engine added 1 question the model missed (${add[0].lens})`);
    qs = [...qs, ...add].slice(0, 8).map((q, i) => ({ ...q, id: 'q' + (i + 1) }));
  }
  return { questions: qs, trace: trace('Partner questions', t0, r, !r.data, extra) };
}

async function grade(items: { id: string; question: string; strongAnswer: string[]; answer: string; follow?: string }[], groqKey?: string) {
  const t0 = Date.now();
  const r = await llmJSON<{ grades: any[] }>(
    `You are a skeptical seed investor judging a founder's answers in a mock partner meeting. For each answer decide: "strong" (specific, evidenced, answers the question), "partial", or "dodged".
Never rewrite the answer or suggest wording; the founder must think it through. Give "has" (what works), "missing" (concrete gaps), and one sharper "followUp" question.
JSON: {"grades":[{"id":string,"verdict":"strong"|"partial"|"dodged","has":[string],"missing":[string],"followUp":string,"reasoning":"one or two sentences"}]}`,
    { answers: items }, x => {
      const g = Array.isArray(x?.grades) ? x.grades : []; const ids = new Set(g.map((v: any) => String(v?.id)));
      return items.every(i => ids.has(i.id)) ? null : 'return one grade per id: ' + items.map(i => i.id).join(', ');
    }, { groqKey });
  const out: Record<string, { grade: Grade; check: Grade }> = {}; let disagree = 0;
  for (const it of items) {
    const q = { strongAnswer: it.strongAnswer } as Question;
    const check = rulesGrade(q, [it.answer, it.follow].filter(Boolean).join(' '));
    const m = r.data?.grades?.find((g: any) => String(g?.id) === it.id);
    const g = sanitizeGrade(m, check);
    if (g.source === 'model' && ((g.verdict === 'strong' && check.verdict === 'dodged') || (g.verdict === 'dodged' && check.verdict === 'strong'))) disagree++;
    out[it.id] = { grade: g, check };
  }
  return { grades: out, trace: trace('Pushback', t0, r, !r.data, [`${items.length} answer(s) judged; rules engine cross-checked each`, ...(disagree ? [`Model and rules disagreed on ${disagree} answer(s); both shown to founder`] : [])]) };
}

export default handler(async req => {
  if (req.method !== 'POST') fail(405, 'POST only');
  limit(req, 20);
  const b = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
  const groqKey = clip(req.headers['x-groq-key'], 120) || undefined;
  const stage = clip(b.stage, 40) || 'Pre-seed'; const sector = clip(b.sector, 60) || 'Startup';
  if (b.step === 'extract') {
    const pitch = String(b.pitch || '').slice(0, 12000).trim();
    if (pitch.length < 200) fail(400, 'Paste at least a paragraph of your pitch (200+ characters).');
    return extract(pitch, stage, sector, groqKey);
  }
  if (b.step === 'questions') {
    const claims = (Array.isArray(b.claims) ? b.claims : []).slice(0, 25) as Claim[];
    if (!claims.length) fail(400, 'Review at least one claim first.');
    return questions(claims, stage, sector, groqKey);
  }
  if (b.step === 'grade') {
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 10).map((i: any) => ({ id: clip(i.id, 10), question: clip(i.question, 300), strongAnswer: (i.strongAnswer || []).map((s: unknown) => clip(s, 120)).slice(0, 4), answer: clip(i.answer, 2500), follow: clip(i.follow, 2500) || undefined }))
      .filter((i: any) => i.answer.length > 0);
    if (!items.length) fail(400, 'Answer at least one question first.');
    return grade(items, groqKey);
  }
  fail(400, 'Unknown step');
});
