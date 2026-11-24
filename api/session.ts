import { randomBytes, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { handler, fail, limit } from './_lib/http.js';
import { db, schema } from './_lib/db.js';
import { readiness, clip, type SessionState } from '../src/shared/agent.js';
const { sessions } = schema;
const tok = (n = 18) => randomBytes(n).toString('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function cleanState(s: any): SessionState {
  if (!s || typeof s !== 'object') fail(400, 'Missing state');
  const json = JSON.stringify(s); if (json.length > 400_000) fail(413, 'Session too large');
  return { ...s, title: clip(s.title, 120) || 'Untitled pitch', pitch: String(s.pitch || '').slice(0, 12000) } as SessionState;
}
const meta = (s: SessionState) => ({ title: s.title, step: Math.floor(Number(s.step) || 0), activeMs: Math.max(0, Math.min(Number(s.activeMs) || 0, 2 ** 31 - 1)),
  tokens: (s.traces || []).reduce((a, t) => a + (Number(t.tokens) || 0), 0), modelCalls: (s.traces || []).reduce((a, t) => a + (Number(t.attempts) || 0), 0),
  readiness: s.step >= 5 ? readiness(s).score : null, finishedAt: s.finishedAt ? new Date(s.finishedAt) : null, updatedAt: new Date() });

export default handler(async req => {
  const b = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
  if (req.method === 'POST') {
    limit(req, 10);
    const state = cleanState(b.state); const id = tok(8); const editToken = tok(); const viewToken = tok(12);
    await db.insert(sessions).values({ id, editToken, viewToken, state, ...meta(state) });
    return { id, editToken, viewToken };
  }
  const id = clip(req.method === 'GET' ? req.query.id : b.id, 40); const k = clip(req.method === 'GET' ? req.query.k : b.k, 60);
  const row = await db.query.sessions.findFirst({ where: eq(sessions.id, id) }) || fail(404, 'Session not found');
  const role = k && same(k, row!.editToken) ? 'owner' : k && same(k, row!.viewToken) ? 'viewer' : fail(403, 'This link is missing its access key');
  if (req.method === 'GET') return { role, state: row!.state, viewToken: role === 'owner' ? row!.viewToken : undefined };
  if (req.method === 'PUT') {
    if (role !== 'owner') fail(403, 'View-only link');
    const state = cleanState(b.state);
    await db.update(sessions).set({ state, ...meta(state) }).where(eq(sessions.id, id));
    return { ok: true };
  }
  if (req.method === 'DELETE') { if (role !== 'owner') fail(403, 'View-only link'); await db.delete(sessions).where(eq(sessions.id, id)); return { ok: true }; }
  fail(405, 'Method not allowed');
});
