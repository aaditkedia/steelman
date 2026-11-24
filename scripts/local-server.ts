// Local stand-in for Vercel: serves dist/ and mounts api/*.ts with a minimal VercelRequest/Response adapter.
// Usage: DATABASE_URL=... npx tsx scripts/local-server.ts   (after npm run build)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
const routes: Record<string, any> = {
  '/api/agent': (await import('../api/agent.ts')).default,
  '/api/session': (await import('../api/session.ts')).default,
  '/api/stats': (await import('../api/stats.ts')).default,
};
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const port = Number(process.env.PORT || 4173);
http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${port}`);
  const fn = routes[url.pathname];
  if (fn) {
    let raw = ''; for await (const c of req) raw += c;
    const r: any = req; r.query = Object.fromEntries(url.searchParams); try { r.body = raw ? JSON.parse(raw) : {}; } catch { r.body = raw; }
    const s: any = res; s.status = (c: number) => { res.statusCode = c; return s; }; s.json = (o: unknown) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); return s; };
    return fn(r, s);
  }
  let p = join('dist', decodeURIComponent(url.pathname));
  try { if (!(await stat(p)).isFile()) throw 0; } catch { p = 'dist/index.html'; }
  res.setHeader('content-type', types[extname(p)] || 'application/octet-stream'); res.end(await readFile(p));
}).listen(port, () => console.log(`Steelman local on http://localhost:${port}`));
