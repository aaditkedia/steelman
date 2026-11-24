import { useEffect, useState } from 'react';
import { Landing } from './pages/Landing';
import { Start } from './pages/Start';
import { Room } from './pages/Room';
import { Method } from './pages/Method';
import { Mine } from './pages/Mine';
export const go = (to: string) => { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')); scrollTo(0, 0); };
export function Link({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) {
  return <a href={to} className={className} onClick={e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }}>{children}</a>;
}
export function Nav({ dark }: { dark?: boolean }) {
  return <nav className={'nav' + (dark ? ' bar' : '')} aria-label="Main"><Link to="/" className="brand">STEEL<span>MAN</span></Link>
    <div><Link to="/method">How it works</Link><Link to="/mine">My sessions</Link><Link to="/start" className="btn small">Start prep</Link></div></nav>;
}
export function Router() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => { const f = () => setPath(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  useEffect(() => { document.title = path === '/' ? 'Steelman · investor prep agent for founders' : 'Steelman'; }, [path]);
  const m = path.match(/^\/s\/([\w-]+)/);
  if (m) return <Room key={m[1]} id={m[1]} k={new URLSearchParams(location.search).get('k') || ''} />;
  if (path === '/start') return <Start />;
  if (path === '/method') return <Method />;
  if (path === '/mine') return <Mine />;
  return <Landing />;
}
