export const groqKey = () => localStorage.getItem('sm_groq') || '';
export async function call<T = any>(url: string, method: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (url.startsWith('/api/agent') && groqKey()) headers['x-groq-key'] = groqKey();
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({ error: 'Network error. Check your connection and try again.' }));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j as T;
}
export type Saved = { id: string; k: string; title: string; savedAt: number };
export const saved = (): Saved[] => JSON.parse(localStorage.getItem('sm_sessions') || '[]');
export function remember(s: Saved) { localStorage.setItem('sm_sessions', JSON.stringify([s, ...saved().filter(x => x.id !== s.id)].slice(0, 30))); }
export function forget(id: string) { localStorage.setItem('sm_sessions', JSON.stringify(saved().filter(x => x.id !== id))); }
export const mmss = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
