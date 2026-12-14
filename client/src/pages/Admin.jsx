import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { api, getKey, clearKey, rs, CATS } from '../api.js';
import { socket } from '../socket.js';
import Login from './Login.jsx';

const empty = { name: '', price: '', cat: 'Mains', e: '🍽', desc: '' };

// Admin screen: manage the menu and print a QR code for every table.
export default function Admin() {
  const [ok, setOk] = useState(!!getKey());
  const [dishes, setDishes] = useState([]);
  const [f, setF] = useState(empty);
  const [keys, setKeys] = useState({}); // each table's secret code, used in its QR link

  useEffect(() => {
    api('/menu').then(setDishes);
    socket.on('menu', setDishes);
    return () => socket.off('menu', setDishes);
  }, []);

  useEffect(() => {
    if (ok) api('/tables').then(setKeys).catch(() => { clearKey(); setOk(false); });
  }, [ok]);

  if (!ok) return <Login onDone={() => setOk(true)} />;

  const guard = p => p.catch(e => { alert(e.message); clearKey(); setOk(false); });
  const add = async () => {
    if (!f.name || !f.price) return;
    await guard(api('/menu', 'POST', f));
    setF(empty);
  };

  return (
    <div className="center">
      <div className="panel">
        <h3>Admin · Menu</h3>
        <div className="form">
          <input placeholder="Dish name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          <input placeholder="Price" type="number" style={{ maxWidth: 90 }} value={f.price} onChange={e => setF({ ...f, price: e.target.value })} />
          <input placeholder="Emoji" style={{ maxWidth: 70 }} value={f.e} onChange={e => setF({ ...f, e: e.target.value })} />
          <select value={f.cat} onChange={e => setF({ ...f, cat: e.target.value })}>
            {CATS.map(c => <option key={c}>{c}</option>)}
          </select>
          <button className="sm" onClick={add}>Add dish</button>
        </div>

        {dishes.map(d => (
          <div className="item" key={d.id}>
            <span>{d.e} {d.name}<small>{d.cat} · {rs(d.price)}</small></span>
            <button className="sm g" onClick={() => guard(api('/menu/' + d.id, 'DELETE'))}>Delete</button>
          </div>
        ))}

        <div className="h4" style={{ marginTop: 14 }}>TABLE QR CODES (print and stick on each table)</div>
        <div className="qrs">
          {Object.entries(keys).map(([n, key]) => {
            const link = `${window.location.origin}/t/${n}?k=${key}`;
            return (
              <div className="qrc" key={n}>
                <QRCodeSVG value={link} size={96} />
                <div>Table {n}</div>
                <a href={link} target="_blank" rel="noreferrer">Open ↗</a>
              </div>
            );
          })}
        </div>

        <div className="foot">
          <Link to="/staff">Staff</Link>
          <button className="sm g" onClick={() => { clearKey(); setOk(false); }}>Logout</button>
        </div>
      </div>
    </div>
  );
}
