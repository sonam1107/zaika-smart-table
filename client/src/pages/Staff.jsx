import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getKey, clearKey, rs, STATUS } from '../api.js';
import { socket } from '../socket.js';
import Login from './Login.jsx';

// Staff screen: live floor map, waiter calls and kitchen orders.
export default function Staff() {
  const [ok, setOk] = useState(!!getKey());
  const [s, setS] = useState({ tables: {}, orders: [], calls: [] });

  useEffect(() => {
    if (!ok) return;
    api('/state').then(setS);
    socket.on('state', setS); // live updates, no refresh needed
    return () => socket.off('state', setS);
  }, [ok]);

  if (!ok) return <Login onDone={() => setOk(true)} />;

  const act = (path, method) => api(path, method).catch(e => { alert(e.message); clearKey(); setOk(false); });
  const pending = s.orders.filter(o => !o.done);

  return (
    <div className="center">
      <div className="panel">
        <h3>Zaika · Staff <span className="live">● LIVE</span></h3>
        <div className="h4">FLOOR MAP</div>
        <div className="grid">
          {Object.entries(s.tables).map(([n, st]) => (
            <div key={n} className={'cell ' + (st === 'help' || st === 'bill' ? 'hot' : '')}>
              T{n}<small>{STATUS[st]}</small>
            </div>
          ))}
        </div>

        <div className="h4">WAITER CALLS</div>
        {s.calls.length === 0 && <div className="item muted">No calls right now</div>}
        {s.calls.map(c => c.kind === 'Payment' ? (
          // customer wants to pay: collect the money, then confirm
          <div className="item pay" key={c.id}>
            <span>💰 Table {c.table} wants to pay <b>{rs(c.amount)}</b> by <b>{c.method}</b>
              <small>{c.tip ? 'Includes ' + c.tip + '% tip' : 'No tip'}</small>
            </span>
            <button className="sm" onClick={() => act('/pay/' + c.table, 'POST')}>Payment received ✓</button>
          </div>
        ) : (
          <div className="item" key={c.id}>
            <span>🔔 Table {c.table} needs: <b>{c.kind}</b></span>
            <button className="sm" onClick={() => act('/calls/' + c.id, 'DELETE')}>On my way ✓</button>
          </div>
        ))}

        <div className="h4" style={{ marginTop: 14 }}>KITCHEN ORDERS</div>
        {pending.length === 0 && <div className="item muted">No pending orders</div>}
        {pending.map(o => (
          <div className="item" key={o.id}>
            <span>Table {o.table}
              <small>{o.items.map(i => `${i.qty}x ${i.name} (${i.size}, ${i.spice})`).join(', ')}</small>
            </span>
            <button className="sm" onClick={() => act('/orders/' + o.id + '/serve', 'POST')}>Mark served</button>
          </div>
        ))}

        <div className="foot">
          <Link to="/admin">Admin</Link>
          <button className="sm g" onClick={() => { clearKey(); setOk(false); }}>Logout</button>
        </div>
      </div>
    </div>
  );
}
