// Zaika Smart Table - backend
// Express (REST API) + Socket.io (live updates) + a simple JSON file as database.
// Safety: customer requests need the table's secret code (from its QR link),
// and only staff can mark a bill as paid.
import express from 'express';
import cors from 'cors';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 5000;
const STAFF_KEY = process.env.STAFF_PASSWORD || 'zaika123'; // change this before going live!
const TABLES = 6;
const FILE = path.join(__dirname, 'data.json');
const CATS = ['Starters', 'Mains', 'Breads', 'Desserts', 'Drinks'];
const CALL_KINDS = ['Waiter', 'Water', 'Napkins', 'Bill'];
const PAY_METHODS = ['UPI', 'Cash', 'Card'];
const TIPS = [0, 5, 10, 15];

// ---------- tiny database (data.json) ----------
const seed = {
  dishes: [
    { id: 1, cat: 'Starters', e: '🧆', name: 'Paneer Tikka', desc: 'Smoky tandoori paneer', price: 260, al: ['Dairy'] },
    { id: 2, cat: 'Starters', e: '🥟', name: 'Veg Momos', desc: 'Steamed, with red chutney', price: 180, al: ['Gluten'] },
    { id: 3, cat: 'Mains', e: '🍛', name: 'Paneer Makhani', desc: 'Rich tomato-butter gravy', price: 320, al: ['Dairy', 'Nuts'] },
    { id: 4, cat: 'Mains', e: '🍲', name: 'Dal Makhani', desc: 'Slow-cooked black lentils', price: 280, al: ['Dairy'] },
    { id: 5, cat: 'Mains', e: '🍚', name: 'Veg Biryani', desc: 'Saffron rice, raita', price: 300, al: [] },
    { id: 6, cat: 'Breads', e: '🫓', name: 'Garlic Naan', desc: 'From the tandoor', price: 70, al: ['Gluten', 'Dairy'] },
    { id: 7, cat: 'Drinks', e: '🥭', name: 'Mango Lassi', desc: 'Chilled, thick', price: 120, al: ['Dairy'] },
    { id: 8, cat: 'Drinks', e: '🍋', name: 'Fresh Lime Soda', desc: 'Sweet or salted', price: 80, al: [] },
    { id: 9, cat: 'Desserts', e: '🍮', name: 'Gulab Jamun', desc: 'Two pieces, warm', price: 80, al: ['Dairy', 'Nuts'] }
  ],
  orders: [],    // { id, table, items[], done, paid, createdAt }
  calls: [],     // { id, table, kind }   kind 'Payment' also has { method, tip, amount }
  tableKeys: {}  // { 1: 'a3f9c2', ... } secret code in each table's QR link
};
let db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : seed;
const save = () => fs.writeFileSync(FILE, JSON.stringify(db, null, 2));

// Every table gets a random secret code. Only the QR code on that table has it,
// so nobody can order or pay for another table by changing the number in the link.
db.tableKeys = db.tableKeys || {};
for (let n = 1; n <= TABLES; n++) {
  if (!db.tableKeys[n]) db.tableKeys[n] = crypto.randomBytes(3).toString('hex');
}
// One-time fix for old data.json files: Gulab Jamun is a dessert
db.dishes.forEach(d => { if (d.name === 'Gulab Jamun' && d.cat === 'Mains') d.cat = 'Desserts'; });
save();

// ---------- helpers ----------
// A table's status is worked out from its open calls and orders.
function tableStatus(n) {
  const calls = db.calls.filter(c => c.table === n);
  const isBill = c => c.kind === 'Bill' || c.kind === 'Payment';
  if (calls.some(c => !isBill(c))) return 'help';
  if (calls.some(isBill)) return 'bill';
  const orders = db.orders.filter(o => o.table === n && !o.paid);
  if (orders.some(o => !o.done)) return 'ordering';
  if (orders.length) return 'eating';
  return 'free';
}
function snapshot() {
  const tables = {};
  for (let n = 1; n <= TABLES; n++) tables[n] = tableStatus(n);
  return { tables, orders: db.orders.filter(o => !o.paid), calls: db.calls };
}
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const push = () => io.emit('state', snapshot());
const pushMenu = () => io.emit('menu', db.dishes);
const staffOnly = (req, res, next) =>
  req.get('x-staff-key') === STAFF_KEY ? next() : res.status(401).json({ error: 'Wrong password' });
const validTable = n => Number.isInteger(n) && n >= 1 && n <= TABLES;
// customer routes: the table number must come with that table's secret code (k)
const tableOnly = (req, res, next) => {
  const table = Number(req.params.table ?? req.body.table);
  const k = req.query.k ?? req.body.k;
  if (!validTable(table) || db.tableKeys[table] !== k) {
    return res.status(403).json({ error: 'Please scan the QR code on your table again.' });
  }
  req.table = table;
  next();
};
const billFor = table => {
  const items = db.orders.filter(o => o.table === table && !o.paid).flatMap(o => o.items);
  return { items, total: items.reduce((a, i) => a + i.price * i.qty, 0) };
};

app.use(cors());
app.use(express.json());

// ---------- public API (customers) ----------
app.get('/api/menu', (req, res) => res.json(db.dishes));
app.get('/api/state', (req, res) => res.json(snapshot()));

// Place an order. Prices are calculated on the server (never trust the phone).
app.post('/api/orders', tableOnly, (req, res) => {
  const table = req.table;
  const lines = Array.isArray(req.body.items) ? req.body.items : [];
  if (lines.length === 0) return res.status(400).json({ error: 'Your cart is empty' });
  const items = [];
  for (const l of lines) {
    const dish = db.dishes.find(d => d.id === l.dishId);
    const qty = Math.max(1, Math.min(20, Number(l.qty) || 1));
    if (!dish) continue;
    const size = l.size === 'Half' ? 'Half' : 'Full';
    items.push({
      name: dish.name, e: dish.e, size, spice: ['Mild', 'Medium', 'Hot'].includes(l.spice) ? l.spice : 'Medium', qty,
      price: Math.round(size === 'Half' ? dish.price * 0.7 : dish.price)
    });
  }
  if (!items.length) return res.status(400).json({ error: 'No valid dishes' });
  const order = { id: Date.now(), table, items, done: false, paid: false, createdAt: new Date().toISOString() };
  db.orders.push(order);
  save(); push();
  res.json(order);
});

// Customer calls the waiter (kind: Waiter, Water, Napkins, Bill)
app.post('/api/calls', tableOnly, (req, res) => {
  const table = req.table;
  const kind = CALL_KINDS.includes(req.body.kind) ? req.body.kind : 'Waiter';
  // same request already waiting? don't add it again
  const open = db.calls.find(c => c.table === table && c.kind === kind);
  if (open) return res.json({ ...open, repeat: true });
  const call = { id: Date.now() + Math.random(), table, kind };
  db.calls.push(call);
  save(); push();
  res.json(call);
});

// The table's bill. "payment" is set while the waiter still has to confirm a payment.
app.get('/api/bill/:table', tableOnly, (req, res) => {
  const payment = db.calls.find(c => c.table === req.table && c.kind === 'Payment') || null;
  res.json({ ...billFor(req.table), payment });
});

// Customer says "I want to pay by UPI / Cash / Card". The bill is NOT paid yet:
// the waiter collects the money and presses "Payment received" (route below).
app.post('/api/pay-request/:table', tableOnly, (req, res) => {
  const table = req.table;
  const { total } = billFor(table);
  if (!total) return res.status(400).json({ error: 'There is nothing to pay yet' });
  if (!PAY_METHODS.includes(req.body.method)) return res.status(400).json({ error: 'Choose how you want to pay' });
  const tip = TIPS.includes(Number(req.body.tip)) ? Number(req.body.tip) : 0;
  const amount = Math.round(total * (1 + tip / 100));   // the server works out the amount, not the phone
  db.calls = db.calls.filter(c => !(c.table === table && c.kind === 'Payment'));   // replace an older request
  db.calls.push({ id: Date.now() + Math.random(), table, kind: 'Payment', method: req.body.method, tip, amount });
  save(); push();
  res.json({ ok: true, amount });
});

// ---------- staff / admin API (needs x-staff-key header) ----------
app.post('/api/login', (req, res) =>
  req.body.password === STAFF_KEY ? res.json({ ok: true }) : res.status(401).json({ error: 'Wrong password' }));

// Staff got the money: mark the table's orders as paid (connect Razorpay here later)
app.post('/api/pay/:table', staffOnly, (req, res) => {
  const table = Number(req.params.table);
  if (!validTable(table)) return res.status(400).json({ error: 'Invalid table' });
  const request = db.calls.find(c => c.table === table && c.kind === 'Payment');
  db.orders.forEach(o => {
    if (o.table === table && !o.paid) { o.paid = true; o.payMethod = request?.method || 'Cash'; o.tip = request?.tip || 0; }
  });
  db.calls = db.calls.filter(c => c.table !== table);
  save(); push();
  res.json({ ok: true });
});

// Staff only: each table's secret code, for printing the QR codes
app.get('/api/tables', staffOnly, (req, res) => res.json(db.tableKeys));

app.delete('/api/calls/:id', staffOnly, (req, res) => {
  db.calls = db.calls.filter(c => String(c.id) !== req.params.id);
  save(); push();
  res.json({ ok: true });
});

app.post('/api/orders/:id/serve', staffOnly, (req, res) => {
  const o = db.orders.find(x => String(x.id) === req.params.id);
  if (o) o.done = true;
  save(); push();
  res.json({ ok: true });
});

app.post('/api/menu', staffOnly, (req, res) => {
  const { name, price, cat, e, desc } = req.body;
  if (!name || !(Number(price) > 0)) return res.status(400).json({ error: 'Name and price needed' });
  const dish = { id: Date.now(), name, price: Number(price), cat: CATS.includes(cat) ? cat : 'Mains', e: e || '🍽', desc: desc || '', al: [] };
  db.dishes.push(dish);
  save(); pushMenu();
  res.json(dish);
});

app.delete('/api/menu/:id', staffOnly, (req, res) => {
  db.dishes = db.dishes.filter(d => String(d.id) !== req.params.id);
  save(); pushMenu();
  res.json({ ok: true });
});

// ---------- live connection ----------
io.on('connection', socket => {
  socket.emit('state', snapshot());
  socket.emit('menu', db.dishes);
});

// ---------- serve the React build when deployed ----------
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

server.listen(PORT, () => console.log(`Zaika server running on http://localhost:${PORT}`));
