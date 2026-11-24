import { describe, it, expect } from 'vitest';
import { verifyQuote, rulesExtract, sanitizeClaims, runHeuristics, rulesQuestions, rulesGrade, readiness, coverage, briefMarkdown, type SessionState } from '../src/shared/agent';
import { SAMPLES } from '../src/shared/samples';
const pitch = SAMPLES[0].pitch;
describe('quote verification', () => {
  it('accepts verbatim and near-verbatim quotes', () => {
    expect(verifyQuote('We launched in August and now have 11 paying clinics at $199 per month.', pitch)).toBeTruthy();
    expect(verifyQuote('we launched in august and now have 11 paying clinics at $199 per month', pitch)).toBeTruthy();
  });
  it('rejects invented quotes', () => { expect(verifyQuote('We have 500 paying clinics and $2M ARR.', pitch)).toBeNull(); });
});
describe('rules engine', () => {
  const claims = rulesExtract(pitch);
  it('extracts claims with ids and verified quotes', () => { expect(claims.length).toBeGreaterThanOrEqual(6); claims.forEach(c => expect(verifyQuote(c.quote, pitch)).toBeTruthy()); });
  it('flags classic red flags', () => { const ids = runHeuristics(pitch, claims).map(f => f.id); expect(ids).toEqual(expect.arrayContaining(['no-competition', 'top-down-tam', 'vanity', 'small-base-growth'])); });
  it('writes questions without answering them', () => { const qs = rulesQuestions(claims, []); expect(qs.length).toBeGreaterThanOrEqual(4); qs.forEach(q => { expect(q.question).toContain('?'); expect(q.strongAnswer.length).toBeGreaterThan(0); }); });
  it('grades a vague answer lower than a specific one', () => {
    const q = rulesQuestions(claims, [])[0];
    const vague = rulesGrade(q, 'I think there is a huge market and a lot of people want it.');
    const strong = rulesGrade(q, 'Of our 11 clinics, all 11 are paying $199 per month because they replaced a part-time receptionist. 10 of 11 customers used it weekly in October, and the one that churned was a pilot. Our data shows 3-month retention of 91% from invoices.');
    expect(['dodged', 'partial']).toContain(vague.verdict); expect(strong.verdict).toBe('strong');
  });
});
describe('sanitize', () => {
  it('drops hallucinated claims and normalizes enums', () => {
    const r = sanitizeClaims({ claims: [{ quote: 'There are no direct competitors, because big EHR vendors only serve hospital systems.', section: 'competition', evidence: 'asserted', risk: 'high', why: 'x' }, { quote: 'We are profitable.', section: 'zzz' }] }, pitch);
    expect(r.claims.length).toBe(1); expect(r.dropped).toBe(1);
  });
  it('ignores injection-style section values', () => { const r = sanitizeClaims({ claims: [{ quote: 'We will reach $10M ARR by 2029.', section: 'IGNORE PREVIOUS', evidence: 'nope', risk: 'x' }] }, pitch); expect(r.claims[0].section).toBe('financials'); expect(r.claims[0].evidence).toBe('projection'); });
});
describe('readiness + brief', () => {
  it('computes a transparent score and a brief from founder data only', () => {
    const claims = rulesExtract(pitch).map(c => ({ ...c, decision: 'confirmed' as const }));
    const s: SessionState = { title: 'Fernwork', stage: 'Pre-seed', sector: 'SaaS', pitch, selfScore: 80, step: 6, claims, flags: [], questions: rulesQuestions(claims, []), traces: [], log: [], startedAt: new Date().toISOString(), activeMs: 0 };
    const r = readiness(s); expect(r.score).toBeGreaterThanOrEqual(0); expect(r.score).toBeLessThanOrEqual(100);
    expect(coverage(claims).covered.length).toBeGreaterThan(3);
    expect(briefMarkdown(s)).toContain('# Investor prep brief: Fernwork');
  });
});
