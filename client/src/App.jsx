import { Routes, Route, Link, Navigate } from 'react-router-dom';
import Customer from './pages/Customer.jsx';
import Staff from './pages/Staff.jsx';
import Admin from './pages/Admin.jsx';

// Routes:  /t/5 = customer at table 5,  /staff = floor map,  /admin = menu + QR codes
export default function App() {
  return (
    <Routes>
      <Route path="/t/:table" element={<Customer />} />
      <Route path="/staff" element={<Staff />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/" element={<Home />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

function Home() {
  return (
    <div className="home">
      <h1 className="logo big">Zaika<em>.</em></h1>
      <p>Smart Table · Scan · Order · Call · Pay</p>
      <div className="links">
        <Link to="/staff">🧑‍🍳 Staff floor map</Link>
        <Link to="/admin">⚙ Admin + table QR codes</Link>
      </div>
      <small>Customer page: open Admin and click “Open” under a table's QR code (each table has its own secret link).
        Open it next to the Staff page to see live updates.</small>
    </div>
  );
}
