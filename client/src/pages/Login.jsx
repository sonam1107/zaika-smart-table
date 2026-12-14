import { useState } from 'react';
import { api, setKey } from '../api.js';

// Simple password screen shared by Staff and Admin pages.
export default function Login({ onDone }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const submit = async e => {
    e.preventDefault();
    try {
      await api('/login', 'POST', { password: pw });
      setKey(pw);
      onDone();
    } catch (x) {
      setErr(x.message);
    }
  };
  return (
    <div className="center">
      <form className="panel login" onSubmit={submit}>
        <h3>Staff login</h3>
        <input type="password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="sm">Login</button>
        {err && <div className="err">{err}</div>}
        <small>Default password: zaika123 (change it in server/index.js or with STAFF_PASSWORD)</small>
      </form>
    </div>
  );
}
