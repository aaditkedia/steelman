import type { VercelRequest, VercelResponse } from '@vercel/node';
export class HttpErr extends Error { constructor(public code: number, msg: string) { super(msg); } }
export const fail = (code: number, msg: string): never => { throw new HttpErr(code, msg); };
const hits = new Map<string, number[]>();
export function limit(req: VercelRequest, perMin: number) {
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0]; const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000); arr.push(now); hits.set(ip, arr);
  if (arr.length > perMin) fail(429, 'Slow down a little. Try again in a minute.');
}
export function handler(fn: (req: VercelRequest, res: VercelResponse) => Promise<unknown>) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('cache-control', 'no-store');
    try { const out = await fn(req, res); if (!res.headersSent) res.status(200).json(out); }
    catch (e: any) { const code = e instanceof HttpErr ? e.code : 500; if (code === 500) console.error(e); res.status(code).json({ error: code === 500 ? 'Server error' : e.message }); }
  };
}
