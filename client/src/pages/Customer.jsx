import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, rs, CATS } from '../api.js';
import { socket } from '../socket.js';

// Customer phone screen. Opened by scanning the table QR code: /t/5?k=a3f9c2
// (k = the table's secret code, printed only in that table's QR code)
export default function Customer() {
  const table = Number(useParams().table) || 1;
  const k = useSearchParams()[0].get('k') || '';
  const cartKey = 'zaika-cart-' + table;
  const [dishes, setDishes] = useState([]);
  const [view, setView] = useState('menu'); // menu | cart | call | bill
  const [cat, setCat] = useState('Mains');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null); // dish opened in the popup
  const [size, setSize] = useState('Full');
  const [spice, setSpice] = useState('Medium');
  // the cart is kept in the browser, so a page reload does not empty it
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem(cartKey) || '[]'));
  const [bill, setBill] = useState({ items: [], total: 0, payment: null });
  const [split, setSplit] = useState(1);
  const [tip, setTip] = useState(10);
  const [pay, setPay] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');            // shown in red when something fails
  const [badLink, setBadLink] = useState(false); // wrong or missing table code
  const [paid, setPaid] = useState(false);
  const waitingPay = useRef(false);              // true while the waiter has to confirm our payment

  useEffect(() => { localStorage.setItem(cartKey, JSON.stringify(cart)); }, [cart, cartKey]);

  const loadBill = () => api('/bill/' + table + '?k=' + encodeURIComponent(k))
    .then(b => {
      // the waiter pressed "Payment received": our request is gone and nothing is left to pay
      if (waitingPay.current && !b.payment && b.items.length === 0) setPaid(true);
      waitingPay.current = !!b.payment;
      setBill(b);
    })
    .catch(e => { if (e.message.includes('QR code')) setBadLink(true); });

  useEffect(() => {
    api('/menu').then(setDishes).catch(() => setErr('Cannot reach the restaurant. Check your internet and reload.'));
    loadBill();
    socket.on('menu', setDishes); // admin changed the menu
    socket.on('state', loadBill); // orders changed
    return () => { socket.off('menu', setDishes); socket.off('state', loadBill); };
  }, [table, k]);

  // runs a request; if it fails, shows the reason instead of doing nothing
  const tryIt = async fn => {
    setErr('');
    try { await fn(); } catch (e) { setErr(e.message); }
  };

  const list = dishes.filter(d => (q ? true : d.cat === cat) && d.name.toLowerCase().includes(q.toLowerCase()));
  const cartN = cart.reduce((a, c) => a + c.qty, 0);
  const cartT = cart.reduce((a, c) => a + c.qty * c.price, 0);
  const withTip = bill.total * (1 + tip / 100);

  const openDish = d => { setSel(d); setSize('Full'); setSpice('Medium'); };
  const addToCart = () => {
    const price = size === 'Half' ? sel.price * 0.7 : sel.price;
    const key = sel.id + size + spice;
    setPaid(false);
    setCart(c => c.find(i => i.key === key)
      ? c.map(i => (i.key === key ? { ...i, qty: i.qty + 1 } : i))
      : [...c, { key, dishId: sel.id, name: sel.name, e: sel.e, size, spice, qty: 1, price }]);
    setSel(null);
  };
  const changeQty = (key, d) =>
    setCart(c => c.map(i => (i.key === key ? { ...i, qty: i.qty + d } : i)).filter(i => i.qty > 0));

  const placeOrder = () => tryIt(async () => {
    await api('/orders', 'POST', { table, k, items: cart.map(({ dishId, size, spice, qty }) => ({ dishId, size, spice, qty })) });
    setCart([]); setView('menu');
  });
  const callStaff = kind => tryIt(async () => {
    setMsg('');
    const c = await api('/calls', 'POST', { table, k, kind });
    setMsg(c.repeat ? 'Already asked for ' + kind + '. Staff is coming, please wait.' : 'Request sent: ' + kind + '. Staff has been notified.');
  });
  const payNow = () => tryIt(async () => {
    await api('/pay-request/' + table, 'POST', { k, method: pay, tip });
    setPay(''); loadBill();
  });

  if (badLink) {
    return (
      <div className="center"><div className="phone"><div className="body">
        <div className="empty">📷<br />This link is not valid.<br />Please scan the QR code on your table.</div>
      </div></div></div>
    );
  }

  return (
    <div className="center">
      <div className="phone">
        <div className="ph-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div><h2>Zaika.</h2><small>INDORE · DINE-IN</small></div>
          <span className="pill">TABLE {table}</span>
        </div>

        <div className="body">
          {err && <div className="warn" onClick={() => setErr('')}>⚠ {err}</div>}
          {view === 'menu' && (
            <div>
              <input className="search" placeholder="Search dishes" value={q} onChange={e => setQ(e.target.value)} />
              <div className="cats">
                {CATS.map(c => (
                  <button key={c} className={cat === c && !q ? 'on' : ''} onClick={() => { setCat(c); setQ(''); }}>{c}</button>
                ))}
              </div>
              {list.length === 0 && <div className="empty">No dishes found</div>}
              {list.map(d => (
                <div className="dish" key={d.id} onClick={() => openDish(d)}>
                  <div className="im">{d.e}</div>
                  <div><b>{d.name}</b><small>{d.desc}</small></div>
                  <div className="r">{rs(d.price)}<br /><button className="plus">+</button></div>
                </div>
              ))}
            </div>
          )}

          {view === 'cart' && (
            <div>
              <h3 style={{ margin: '6px 0' }}>Your order</h3>
              {cart.length === 0 && <div className="empty">Cart is empty. Add dishes from the menu.</div>}
              {cart.map(c => (
                <div className="row" key={c.key}>
                  <span>{c.e} {c.name}<br /><small style={{ color: '#8d7f74' }}>{c.size} · {c.spice}</small></span>
                  <span className="opt">
                    <button onClick={() => changeQty(c.key, -1)}>-</button>
                    <b style={{ padding: '6px 4px' }}>{c.qty}</b>
                    <button onClick={() => changeQty(c.key, 1)}>+</button>
                  </span>
                </div>
              ))}
              {cart.length > 0 && (
                <>
                  <div className="row"><b>Total</b><b>{rs(cartT)}</b></div>
                  <button className="cta" onClick={placeOrder}>Place order</button>
                </>
              )}
              {bill.items.length > 0 && <div className="ok">Your order is with the kitchen. See the Bill tab for the total.</div>}
            </div>
          )}

          {view === 'call' && (
            <div style={{ textAlign: 'center' }}>
              <h3 style={{ marginTop: 6, textAlign: 'left' }}>Need something?</h3>
              <button className="bell" onClick={() => callStaff('Waiter')}><span>🔔</span>Call waiter</button>
              <div className="opt" style={{ justifyContent: 'center' }}>
                {['Water', 'Napkins', 'Bill'].map(k => <button key={k} onClick={() => callStaff(k)}>{k}</button>)}
              </div>
              {msg && <div className="ok">{msg}</div>}
            </div>
          )}

          {view === 'bill' && (
            <div>
              <h3 style={{ margin: '6px 0' }}>Your bill</h3>
              {paid && <div className="ok">Payment done. Thank you! Visit again 🙏</div>}
              {!paid && bill.items.length === 0 && <div className="empty">No orders yet</div>}
              {bill.payment && (
                <div className="ok">
                  ⏳ Waiting for the waiter to confirm your payment of <b>{rs(bill.payment.amount)}</b> by {bill.payment.method}.
                </div>
              )}
              {!paid && bill.items.length > 0 && !bill.payment && (
                <div>
                  {bill.items.map((c, i) => (
                    <div className="row" key={i}><span>{c.name} x{c.qty}</span><b>{rs(c.qty * c.price)}</b></div>
                  ))}
                  <div className="row"><b>Total</b><b>{rs(bill.total)}</b></div>
                  <div className="h4 dark">SPLIT</div>
                  <div className="opt">
                    {[1, 2, 3].map(n => (
                      <button key={n} className={split === n ? 'on' : ''} onClick={() => setSplit(n)}>{n === 1 ? 'No split' : n + ' ways'}</button>
                    ))}
                  </div>
                  <div className="h4 dark">TIP</div>
                  <div className="opt">
                    {[0, 5, 10, 15].map(n => (
                      <button key={n} className={tip === n ? 'on' : ''} onClick={() => setTip(n)}>{n}%</button>
                    ))}
                  </div>
                  <div className="row" style={{ marginTop: 8 }}>
                    <b>Each person pays</b><b style={{ color: '#ff5a36', fontSize: 18 }}>{rs(withTip / split)}</b>
                  </div>
                  <div className="h4 dark">PAY AT TABLE</div>
                  {['UPI', 'Cash', 'Card'].map(m => (
                    <button key={m} className={'pm ' + (pay === m ? 'on' : '')} onClick={() => setPay(m)}>{m}</button>
                  ))}
                  <button className="cta" disabled={!pay} onClick={payNow}>Pay {rs(withTip)}</button>
                  <small style={{ display: 'block', color: '#8d7f74', marginTop: 6 }}>The waiter will collect it and confirm.</small>
                  <button className="cta alt" onClick={() => callStaff('Bill')}>Ask waiter to bring the bill</button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="nav">
          <button className={view === 'menu' ? 'on' : ''} onClick={() => setView('menu')}>🍽<br />Menu</button>
          <button className={view === 'cart' ? 'on' : ''} onClick={() => setView('cart')}>🛒<br />Cart{cartN > 0 && <b>{cartN}</b>}</button>
          <button className={view === 'call' ? 'on' : ''} onClick={() => setView('call')}>🔔<br />Call</button>
          <button className={view === 'bill' ? 'on' : ''} onClick={() => setView('bill')}>🧾<br />Bill</button>
        </div>

        {sel && (
          <div className="modal" onClick={() => setSel(null)}>
            <div className="sheet" onClick={e => e.stopPropagation()}>
              <div className="bigemoji">{sel.e}</div>
              <h3 style={{ textAlign: 'center', fontFamily: 'Georgia,serif' }}>{sel.name}</h3>
              <div style={{ textAlign: 'center', color: '#8d7f74', fontSize: 13, marginBottom: 8 }}>{sel.desc}</div>
              <div className="row">
                <span>Allergens</span>
                <span>{sel.al.length ? sel.al.map(a => <span className="chip" key={a}>{a}</span>) : 'None'}</span>
              </div>
              <div className="row">
                <span>Spice level</span>
                <span className="opt">{['Mild', 'Medium', 'Hot'].map(s => (
                  <button key={s} className={spice === s ? 'on' : ''} onClick={() => setSpice(s)}>{s}</button>
                ))}</span>
              </div>
              <div className="row">
                <span>Size</span>
                <span className="opt">{['Half', 'Full'].map(s => (
                  <button key={s} className={size === s ? 'on' : ''} onClick={() => setSize(s)}>{s}</button>
                ))}</span>
              </div>
              <button className="cta" onClick={addToCart}>
                Add to order · {rs(size === 'Half' ? sel.price * 0.7 : sel.price)}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
