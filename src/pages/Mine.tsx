import { useState } from 'react';
import { Nav, Link } from '../Router';
import { saved, forget } from '../api';
export function Mine() {
  const [list, setList] = useState(saved());
  return <><Nav dark /><main className="page narrow">
    <h1 className="display small">My prep sessions</h1>
    <p className="muted">Saved in this browser only. Anyone with a session link can open it, so share the view-only link instead.</p>
    {list.length === 0 ? <div className="card"><p>No sessions yet.</p><Link to="/start" className="btn">Start one</Link></div> :
      <div className="deal-list">{list.map(s => <div key={s.id} className="deal-row"><Link to={`/s/${s.id}?k=${s.k}`}>{s.title}<small>{new Date(s.savedAt).toLocaleString()}</small></Link>
        <button className="ghost small" onClick={() => { forget(s.id); setList(saved()); }}>Remove from list</button></div>)}</div>}
  </main></>;
}
