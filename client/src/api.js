// Small helper to talk to the server. Staff password is kept in sessionStorage.
export const getKey = () => sessionStorage.getItem('staffKey') || '';
export const setKey = k => sessionStorage.setItem('staffKey', k);
export const clearKey = () => sessionStorage.removeItem('staffKey');

const OFFLINE = 'No connection to the restaurant. Try again.';

export async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-staff-key': getKey() },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error(OFFLINE); // no internet
  }
  const data = await res.json().catch(() => ({}));
  // 5xx without a message = the server is down or crashed
  if (!res.ok) throw new Error(data.error || (res.status >= 500 ? OFFLINE : 'Something went wrong'));
  return data;
}

export const rs = n => '₹' + Math.round(n).toLocaleString('en-IN');
export const STATUS = { free: 'FREE', eating: 'EATING', ordering: 'ORDERING', help: 'HELP', bill: 'BILL' };
export const CATS = ['Starters', 'Mains', 'Breads', 'Desserts', 'Drinks'];
