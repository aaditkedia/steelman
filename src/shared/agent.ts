// Steelman shared agent logic: types, validation, and the deterministic "rules engine"
// used for verification, scoring, and as a transparent fallback when no free model answers.

export const SECTIONS = ['purpose', 'problem', 'solution', 'why_now', 'market', 'competition', 'business_model', 'traction', 'team', 'financials', 'ask'] as const;
export type Section = typeof SECTIONS[number];
export const SECTION_LABEL: Record<Section, string> = {
  purpose: 'Company purpose', problem: 'Problem', solution: 'Solution', why_now: 'Why now', market: 'Market size',
  competition: 'Competition', business_model: 'Business model', traction: 'Traction', team: 'Team', financials: 'Financials', ask: 'The ask',
};
export const EVIDENCE = ['measured', 'cited', 'asserted', 'projection'] as const;
export type Evidence = typeof EVIDENCE[number];
export const EVIDENCE_LABEL: Record<Evidence, string> = { measured: 'Measured by you', cited: 'Cites a source', asserted: 'Assertion, no proof', projection: 'Forecast' };
export type Risk = 'low' | 'med' | 'high';
export type Decision = 'pending' | 'confirmed' | 'corrected' | 'assumption' | 'overruled' | 'removed';

export type Claim = {
  id: string; quote: string; section: Section; evidence: Evidence; risk: Risk; why: string;
  verified: boolean; source: 'model' | 'rules';
  decision: Decision; correction?: string; note?: string;
};
export type Flag = { id: string; title: string; detail: string; claimIds: string[]; heuristic: string };
export type Lens = 'market' | 'traction' | 'team' | 'moat' | 'economics' | 'risk';
export type Question = {
  id: string; claimIds: string[]; question: string; why: string; strongAnswer: string[]; severity: Risk; lens: Lens;
  source: 'model' | 'rules'; answer?: string; grade?: Grade; rebuttal?: string; followAnswer?: string; skipped?: boolean;
};
export type Grade = { verdict: 'strong' | 'partial' | 'dodged'; has: string[]; missing: string[]; followUp: string; reasoning: string; source: 'model' | 'rules' };
export type Trace = { step: string; engine: string; model: string; ms: number; tokens: number; attempts: number; fallback: boolean; notes: string[]; at: string };
export type LogEntry = { at: string; who: 'agent' | 'founder' | 'system'; text: string };

export type SessionState = {
  title: string; stage: string; sector: string; pitch: string; selfScore: number | null;
  step: number; // 0 start, 1 extracted, 2 claims reviewed, 3 questions, 4 answered, 5 pushback done, 6 signed off
  claims: Claim[]; flags: Flag[]; questions: Question[]; traces: Trace[]; log: LogEntry[];
  startedAt: string; finishedAt?: string; activeMs: number; signedBy?: string;
};

export const clip = (s: unknown, n = 600) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9%$.' ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function sentences(text: string): string[] {
  return text.replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9"“$])/).map(s => s.replace(/^[-*•\d.)\s]+/, '').trim()).filter(s => s.length > 12);
}

/** Checks the model's quote really appears in the pitch. Returns the exact pitch sentence or null. */
export function verifyQuote(quote: string, pitch: string): string | null {
  const q = norm(quote); if (q.length < 8) return null;
  const sents = sentences(pitch);
  if (norm(pitch).includes(q)) return sents.find(s => norm(s).includes(q) || q.includes(norm(s))) || quote.trim();
  const qt = new Set(q.split(' '));
  let best: [number, string] = [0, ''];
  for (const s of sents) {
    const st = norm(s).split(' '); const hit = st.filter(t => qt.has(t)).length;
    const score = hit / Math.max(qt.size, 1);
    if (score > best[0]) best = [score, s];
  }
  return best[0] >= 0.8 ? best[1] : null;
}

const KW: [Section, RegExp][] = [
  ['ask', /\b(raising|raise|round|pre-?seed|seed round|safe|valuation|use of funds|runway)\b/i],
  ['financials', /\b(forecast|projection|by 20\d\d|break-?even|profitab|burn|ebitda)\b/i],
  ['traction', /\b(mrr|arr|revenue|paying|customers|users|pilots?|lois?|waitlist|retention|churn|grew|growth|mom|signups?|downloads)\b/i],
  ['market', /\b(tam|sam|som|market (size|is|of)|billion|\$\d+(\.\d+)?\s?b\b|industry)\b/i],
  ['competition', /\b(competitors?|competition|incumbents?|alternative|unlike|vs\.?|versus|moat)\b/i],
  ['team', /\b(founder|co-?founder|ceo|cto|team|ex-|previously|years of experience|phd|hired)\b/i],
  ['business_model', /\b(pricing|price|per seat|subscription|take rate|margin|cac|ltv|payback|charge|\/mo|per month)\b/i],
  ['why_now', /\b(why now|recent(ly)?|new regulation|just became|shift|since 20\d\d|post-covid|llms?)\b/i],
  ['problem', /\b(problem|pain|struggle|waste|lose|losing|hours|manual|frustrat)\b/i],
  ['solution', /\b(we built|our (product|platform|app|agent)|solution|automates?|lets? (users|teams))\b/i],
  ['purpose', /\b(mission|vision|we help|we are building)\b/i],
];
export function guessSection(s: string): Section { for (const [sec, re] of KW) if (re.test(s)) return sec; return 'solution'; }
export function guessEvidence(s: string): Evidence {
  if (/\b(will|expect|project(ed|ion)?|forecast|by 20\d\d|plan to|aim to|could reach)\b/i.test(s)) return 'projection';
  if (/\b(according to|source:|per |survey|report|study|gartner|statista|census|\(\d{4}\)|https?:)/i.test(s)) return 'cited';
  if (/\d/.test(s) && /\b(we (have|had|grew|signed|closed|onboarded)|paying|currently|today|last (month|quarter)|in \d+ (weeks|months))\b/i.test(s)) return 'measured';
  return 'asserted';
}

export type Heuristic = { id: string; test: RegExp; title: string; detail: string; heuristic: string };
export const HEURISTICS: Heuristic[] = [
  { id: 'no-competition', test: /\b(no (real |direct )?competit(ors|ion)|nobody else|no one else|first (ever|company)|only (company|solution))\b/i, title: '"No competition" claim', detail: 'Investors read "no competitors" as "has not looked" or "no market". Name the real alternatives, including spreadsheets and doing nothing.', heuristic: 'Common partner-meeting objection; Sequoia\'s outline asks for a competition slide for this reason.' },
  { id: 'top-down-tam', test: /\b(1|one|2|5) ?% of\b|\b(trillion|\$\d{2,}\s?(b|bn|billion))\b/i, title: 'Top-down market size', detail: 'A big headline number or "just 1% of the market" is top-down. Partners want bottom-up math: number of reachable buyers × price.', heuristic: 'Bottom-up sizing (customers × ACV) is the standard VC expectation.' },
  { id: 'vanity', test: /\b(downloads|signups?|waitlist|followers|impressions|page views|lois?|letters of intent)\b/i, title: 'Vanity or soft traction', detail: 'Signups, waitlists and LOIs are interest, not usage or revenue. Expect to be asked how many became active or paying.', heuristic: 'Seed investors weight retention and revenue above top-of-funnel counts.' },
  { id: 'hockey-stick', test: /\b(\d{2,3}x|\$\d+\s?m(illion)? (arr|revenue) by 20\d\d|10,?000 customers by)\b/i, title: 'Aggressive forecast', detail: 'A steep forecast without the drivers behind it (pipeline, conversion, sales capacity) invites skepticism.', heuristic: 'Forecasts are judged on assumptions, not on the end number.' },
  { id: 'small-base-growth', test: /\b\d{2,3}% (mom|month[- ]over[- ]month|growth)\b/i, title: 'Growth rate without the base', detail: 'High percentage growth from a tiny base can mean very little. State the absolute numbers next to the rate.', heuristic: 'Partners ask for absolute numbers alongside percentage growth.' },
  { id: 'ai-wrapper', test: /\b(powered by (gpt|chatgpt|openai|ai)|uses? ai to)\b/i, title: 'Defensibility of the AI', detail: 'If the core is a general model, expect "what stops OpenAI or an incumbent from shipping this next quarter?".', heuristic: 'Moat questions are standard for AI application startups.' },
];

export function runHeuristics(pitch: string, claims: Claim[]): Flag[] {
  const out: Flag[] = [];
  for (const h of HEURISTICS) {
    if (!h.test.test(pitch)) continue;
    const ids = claims.filter(c => h.test.test(c.quote)).map(c => c.id);
    out.push({ id: h.id, title: h.title, detail: h.detail, claimIds: ids, heuristic: h.heuristic });
  }
  return out;
}

export function coverage(claims: Claim[]): { covered: Section[]; missing: Section[] } {
  const live = claims.filter(c => c.decision !== 'removed');
  const covered = SECTIONS.filter(s => live.some(c => c.section === s));
  return { covered, missing: SECTIONS.filter(s => !covered.includes(s)) };
}

function riskFor(s: string, ev: Evidence): Risk {
  if (HEURISTICS.some(h => h.test.test(s))) return 'high';
  if (ev === 'asserted' && /\d|best|only|first|largest|leading/i.test(s)) return 'med';
  if (ev === 'projection') return 'med';
  return 'low';
}

/** Rules-engine claim extraction (fallback and cross-check). */
export function rulesExtract(pitch: string): Claim[] {
  const out: Claim[] = [];
  for (const s of sentences(pitch)) {
    const claimy = /\d|%|\$|\b(only|first|best|largest|leading|no competit|unique|proprietary|patent|ex-|previously|customers?|users?|revenue|market|raising)\b/i.test(s);
    if (!claimy) continue;
    const ev = guessEvidence(s);
    out.push({ id: '', quote: s.slice(0, 400), section: guessSection(s), evidence: ev, risk: riskFor(s, ev), why: ev === 'asserted' ? 'Stated without data or a source.' : ev === 'projection' ? 'A forecast. Investors will test the assumptions behind it.' : ev === 'cited' ? 'Cites an outside source. Have it ready.' : 'A number you measured. Be ready to show how.', verified: true, source: 'rules', decision: 'pending' });
    if (out.length >= 14) break;
  }
  return out.map((c, i) => ({ ...c, id: 'c' + (i + 1) }));
}

/** Normalizes and verifies model output; drops hallucinated quotes. */
export function sanitizeClaims(raw: unknown, pitch: string): { claims: Claim[]; dropped: number } {
  const arr = Array.isArray((raw as any)?.claims) ? (raw as any).claims : [];
  const out: Claim[] = []; let dropped = 0; const seen = new Set<string>();
  for (const r of arr.slice(0, 20)) {
    const quote = verifyQuote(clip(r?.quote, 400), pitch);
    if (!quote || seen.has(norm(quote))) { dropped++; continue; }
    seen.add(norm(quote));
    const section = (SECTIONS as readonly string[]).includes(r?.section) ? r.section as Section : guessSection(quote);
    const evidence = (EVIDENCE as readonly string[]).includes(r?.evidence) ? r.evidence as Evidence : guessEvidence(quote);
    const risk: Risk = ['low', 'med', 'high'].includes(r?.risk) ? r.risk : riskFor(quote, evidence);
    out.push({ id: 'c' + (out.length + 1), quote, section, evidence, risk, why: clip(r?.why, 240) || 'Flagged by the model.', verified: true, source: 'model', decision: 'pending' });
  }
  return { claims: out, dropped };
}

const TEMPLATES: Record<Section, { q: string; why: string; strong: string[]; lens: Lens }> = {
  market: { q: 'Walk me through the market size bottom-up. How many buyers can you actually reach, and what does each pay per year?', why: 'Top-down numbers are easy to inflate; bottom-up math shows you understand your buyer.', strong: ['Number of reachable buyers', 'Price per buyer per year', 'Where the count comes from'], lens: 'market' },
  traction: { q: 'Of the customers you mention, how many are paying, how many are active weekly, and what does retention look like after 3 months?', why: 'Partners separate interest from usage and usage from revenue.', strong: ['Paying vs. free counts', 'A retention or repeat-usage number', 'Time period'], lens: 'traction' },
  competition: { q: 'Who do customers use today instead of you, and why will they switch?', why: 'Every real problem already has an alternative, even if it is a spreadsheet.', strong: ['Named alternatives', 'A specific reason to switch', 'Evidence from a customer'], lens: 'moat' },
  team: { q: 'Why is this team the one to win this market? What do you know that others do not?', why: 'At seed, the team is most of the bet.', strong: ['Relevant experience or insight', 'A specific unfair advantage', 'Who does what'], lens: 'team' },
  business_model: { q: 'What does it cost you to acquire a customer, and how long until they pay that back?', why: 'Unit economics decide whether growth creates or burns value.', strong: ['Customer acquisition cost', 'Price and gross margin', 'Payback period'], lens: 'economics' },
  financials: { q: 'What has to be true for this forecast to happen? Which assumption is the shakiest?', why: 'A forecast is only as good as its drivers.', strong: ['Key drivers (pipeline, conversion)', 'The riskiest assumption named', 'What you will measure'], lens: 'economics' },
  ask: { q: 'What exact milestones will this round get you to, and how many months of runway is that?', why: 'Investors fund the next proof point, not a wish list.', strong: ['Amount and runway in months', 'Milestones to reach', 'How it sets up the next round'], lens: 'risk' },
  why_now: { q: 'Why couldn\'t this company have been built three years ago?', why: 'Timing is a top reason startups succeed or fail.', strong: ['A specific change (tech, regulation, behavior)', 'When it happened', 'Why it favors you'], lens: 'market' },
  problem: { q: 'How do you know this problem is painful enough that people will pay to fix it?', why: 'Pain without willingness to pay is a hobby.', strong: ['Evidence from customer conversations', 'What they spend today', 'How often the pain happens'], lens: 'market' },
  solution: { q: 'What does your product do that a customer could not do with a general tool in an afternoon?', why: 'Tests whether the product is a feature or a company.', strong: ['A concrete capability', 'Why it is hard to copy', 'Proof it works'], lens: 'moat' },
  purpose: { q: 'If this works, what does the company look like in ten years?', why: 'Venture returns need a path to a very large outcome.', strong: ['A clear end state', 'How today\'s wedge leads there'], lens: 'market' },
};

export function rulesQuestions(claims: Claim[], flags: Flag[]): Question[] {
  const live = claims.filter(c => c.decision !== 'removed');
  const order: Section[] = ['traction', 'market', 'competition', 'business_model', 'team', 'ask', 'financials', 'why_now', 'problem', 'solution'];
  const qs: Question[] = [];
  const weak = (c: Claim) => (c.risk === 'high' ? 3 : c.risk === 'med' ? 2 : 1) + (c.decision === 'assumption' ? 2 : 0);
  for (const sec of order) {
    const cs = live.filter(c => c.section === sec).sort((a, b) => weak(b) - weak(a));
    const t = TEMPLATES[sec];
    const missing = cs.length === 0;
    if (missing && !['market', 'competition', 'team', 'traction', 'ask'].includes(sec)) continue;
    const top = cs[0];
    qs.push({ id: '', claimIds: cs.slice(0, 2).map(c => c.id), question: missing ? `Your pitch says nothing about ${SECTION_LABEL[sec].toLowerCase()}. ${t.q}` : t.q, why: top ? `${t.why} Your pitch says: "${clip(top.quote, 140)}"` : t.why, strongAnswer: t.strong, severity: missing || top?.risk === 'high' || flags.some(f => top && f.claimIds.includes(top.id)) ? 'high' : top?.risk === 'med' ? 'med' : 'low', lens: t.lens, source: 'rules' });
  }
  const rank = { high: 0, med: 1, low: 2 } as const;
  return qs.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 7).map((q, i) => ({ ...q, id: 'q' + (i + 1) }));
}

export function sanitizeQuestions(raw: unknown, claims: Claim[]): Question[] {
  const arr = Array.isArray((raw as any)?.questions) ? (raw as any).questions : [];
  const ids = new Set(claims.map(c => c.id));
  const lenses: Lens[] = ['market', 'traction', 'team', 'moat', 'economics', 'risk'];
  return arr.slice(0, 8).map((r: any) => ({
    id: '', claimIds: (Array.isArray(r?.claimIds) ? r.claimIds : []).map(String).filter((x: string) => ids.has(x)).slice(0, 3),
    question: clip(r?.question, 300), why: clip(r?.why, 300),
    strongAnswer: (Array.isArray(r?.strongAnswer) ? r.strongAnswer : []).map((x: unknown) => clip(x, 120)).filter(Boolean).slice(0, 4),
    severity: ['low', 'med', 'high'].includes(r?.severity) ? r.severity : 'med', lens: lenses.includes(r?.lens) ? r.lens : 'risk', source: 'model' as const,
  })).filter((q: Question) => q.question.length > 15 && q.question.includes('?') && q.strongAnswer.length > 0).map((q: Question, i: number) => ({ ...q, id: 'q' + (i + 1) }));
}

const HEDGE = /\b(i think|maybe|probably|hopefully|we believe|should be|kind of|sort of|a lot|many|huge|tons)\b/i;
export function rulesGrade(q: Question, answer: string): Grade {
  const a = answer.trim(); const has: string[] = []; const missing: string[] = [];
  const words = a.split(/\s+/).filter(Boolean).length;
  if (/\d/.test(a)) has.push('Uses concrete numbers'); else missing.push('No numbers. Add at least one concrete figure.');
  if (/\b(because|so that|which means|since)\b/i.test(a)) has.push('Explains the reasoning');
  if (/\b(customer|user|interview|pilot|data|measured|cohort|invoice|contract)\b/i.test(a)) has.push('Points to evidence'); else missing.push('No evidence named (customer data, interviews, contracts).');
  if (HEDGE.test(a)) missing.push('Hedging or vague words weaken it ("I think", "a lot", "huge").');
  if (words < 25) missing.push('Too short to persuade. Aim for 3 to 5 sentences.');
  if (words > 220) missing.push('Too long. A partner will interrupt after about 45 seconds.');
  const kws = q.strongAnswer.flatMap(s => s.toLowerCase().match(/[a-z]{5,}/g) || []);
  const hit = kws.filter(k => a.toLowerCase().includes(k)).length;
  if (kws.length && hit / kws.length < 0.2) missing.push(`Does not clearly cover: ${q.strongAnswer.join('; ')}.`);
  const score = has.length - missing.length;
  const verdict = words < 8 ? 'dodged' : score >= 2 ? 'strong' : score >= -1 ? 'partial' : 'dodged';
  return { verdict, has, missing, followUp: !/\d/.test(a) ? 'Follow-up: can you put a number on that, and tell me where the number comes from?' : missing.some(m => m.startsWith('No evidence')) ? 'Follow-up: how do you know that? Which customer, contract or data set shows it?' : missing.length ? `Follow-up: you did not really cover ${(q.strongAnswer[0] || 'the core of the question').toLowerCase()}. What is the honest answer?` : 'Follow-up: what would have to happen for you to be wrong about this?', reasoning: 'Rules engine: checks numbers, evidence words, hedging, length and coverage of what a strong answer includes.', source: 'rules' };
}

export function sanitizeGrade(r: any, fallback: Grade): Grade {
  if (!r || !['strong', 'partial', 'dodged'].includes(r.verdict)) return fallback;
  const list = (x: unknown) => (Array.isArray(x) ? x : []).map(v => clip(v, 200)).filter(Boolean).slice(0, 5);
  return { verdict: r.verdict, has: list(r.has), missing: list(r.missing), followUp: clip(r.followUp, 260) || fallback.followUp, reasoning: clip(r.reasoning, 400), source: 'model' };
}

/** Transparent readiness score computed only from founder-reviewed data. */
export function readiness(s: Pick<SessionState, 'claims' | 'questions'>) {
  const live = s.claims.filter(c => c.decision !== 'removed');
  const backed = live.filter(c => c.evidence === 'measured' || c.evidence === 'cited').length;
  const evidence = live.length ? backed / live.length : 0;
  const cov = coverage(s.claims).covered.length / SECTIONS.length;
  const graded = s.questions.filter(q => q.grade && !q.skipped);
  const ans = graded.length ? graded.reduce((a, q) => a + (q.grade!.verdict === 'strong' ? 1 : q.grade!.verdict === 'partial' ? 0.5 : 0), 0) / s.questions.length : 0;
  const score = Math.round(100 * (0.3 * evidence + 0.25 * cov + 0.45 * ans));
  return { score, parts: { evidence: Math.round(evidence * 100), coverage: Math.round(cov * 100), answers: Math.round(ans * 100) } };
}

export const MANUAL_BASELINE = [
  { task: 'Re-read the deck and list every claim an investor could challenge', min: 40 },
  { task: 'Check which claims have proof and find the sources', min: 45 },
  { task: 'Write the hardest investor questions you expect', min: 45 },
  { task: 'Draft and rehearse answers with a cofounder or mentor', min: 60 },
  { task: 'Turn it into a Q&A prep doc and assumption list', min: 40 },
];
export const MANUAL_TOTAL = MANUAL_BASELINE.reduce((a, b) => a + b.min, 0);

export function briefMarkdown(s: SessionState): string {
  const r = readiness(s); const live = s.claims.filter(c => c.decision !== 'removed'); const cov = coverage(s.claims);
  const L: string[] = [`# Investor prep brief: ${s.title}`, '', `${s.stage} · ${s.sector} · signed off by ${s.signedBy || 'founder'} on ${new Date(s.finishedAt || Date.now()).toDateString()}`, '',
    `**Readiness ${r.score}/100** (evidence ${r.parts.evidence}%, outline coverage ${r.parts.coverage}%, answer strength ${r.parts.answers}%). Your own estimate before the run: ${s.selfScore ?? 'n/a'}.`, '',
    '## Claims ledger (reviewed by the founder)', ''];
  for (const c of live) L.push(`- **${SECTION_LABEL[c.section]}** · ${EVIDENCE_LABEL[c.evidence]} · ${c.decision}${c.decision === 'corrected' ? ` → "${c.correction}"` : ''}: "${c.quote}"${c.note ? ` (note: ${c.note})` : ''}`);
  const asm = live.filter(c => c.decision === 'assumption');
  L.push('', '## Assumptions to test before the meeting', '', ...(asm.length ? asm.map(c => `- ${c.correction || c.quote}`) : ['- None marked.']));
  L.push('', '## Missing from the pitch (vs. Sequoia\'s public outline)', '', ...(cov.missing.length ? cov.missing.map(m => `- ${SECTION_LABEL[m]}`) : ['- Nothing missing.']));
  L.push('', '## Hard questions and your answers', '');
  for (const q of s.questions) {
    L.push(`### ${q.question}`, '', `*Why they ask:* ${q.why}`, '', q.skipped ? '_Skipped by founder._' : `**Your answer:** ${q.answer || '_not answered_'}`);
    if (q.grade) L.push('', `Agent read: **${q.grade.verdict}**. ${q.grade.missing.length ? 'Gaps: ' + q.grade.missing.join(' ') : ''}`);
    if (q.rebuttal) L.push('', `Founder disagreed with the agent: ${q.rebuttal}`);
    if (q.followAnswer) L.push('', `**Follow-up answer:** ${q.followAnswer}`);
    L.push('');
  }
  L.push('## Decision log', '', ...s.log.map(l => `- ${new Date(l.at).toLocaleTimeString()} · ${l.who}: ${l.text}`));
  L.push('', '---', 'Generated with Steelman. The agent asked the questions; every answer and decision above is the founder\'s own.');
  return L.join('\n');
}
