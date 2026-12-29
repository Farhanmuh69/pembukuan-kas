export const rp = n => {
  const num = Number(n) || 0;
  return (num < 0 ? '-Rp ' : 'Rp ') + Math.abs(Math.round(num)).toLocaleString('id-ID');
};

export const todayWib = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);

export const wibClock = () =>
  new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':') + ' WIB';

export const wibDateTime = t => {
  if (!t) return '-';
  const d = new Date(t);
  const date = d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
  return `${date} • ${time} WIB`;
};

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12);

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(path, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Gagal'), { status: r.status });
  return d;
}

const open = new Promise((ok, no) => {
  const r = indexedDB.open('donat57', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('q', { autoIncrement: true, keyPath: 'no' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

export async function store(method, arg) {
  const db = await open;
  return new Promise((ok, no) => {
    const t = db.transaction('q', 'readwrite');
    const r = t.objectStore('q')[method](arg);
    t.oncomplete = () => ok(r.result);
    t.onerror = () => no(t.error);
  });
}
