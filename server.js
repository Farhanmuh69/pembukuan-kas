import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { User, Branch, Product, Platform, Sale, Expense, Shift, Capital, Audit } from './models.js';

const { MONGO_URL, SESSION_SECRET, PORT = 3000, NODE_ENV, GRAB_FEE_PCT = 0, VERCEL } = process.env;
if (!VERCEL) (await import('node:dns')).setServers(['8.8.8.8', '1.1.1.1']);

const g = globalThis;
const connectDB = () => {
  if (!MONGO_URL) throw new Error('MONGO_URL belum diatur');
  if (!g._donat57MongoPromise) {
    g._donat57MongoPromise = mongoose.connect(MONGO_URL, {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 5
    }).catch(err => {
      g._donat57MongoPromise = null;
      throw err;
    });
  }
  return g._donat57MongoPromise;
};

const app = express(), prod = NODE_ENV === 'production' || Boolean(VERCEL);
if (prod) app.set('trust proxy', 1);
if (!VERCEL) app.use(express.static('public'));
app.use(express.json({ limit: '50kb' }));

let sessionMiddleware;
app.use(async (req, res, next) => {
  try {
    const m = await connectDB();
    if (!sessionMiddleware) {
      if (!SESSION_SECRET) throw new Error('SESSION_SECRET belum diatur');
      sessionMiddleware = session({
        secret: SESSION_SECRET, resave: false, saveUninitialized: false,
        store: MongoStore.create({ client: m.connection.getClient() }),
        cookie: { httpOnly: true, sameSite: 'lax', secure: prod, maxAge: 30 * 864e5 }
      });
    }
    sessionMiddleware(req, res, next);
  } catch (err) {
    next(err);
  }
});

const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }); };
const id = z.string().regex(/^[a-f\d]{24}$/i), text = z.string().trim().min(1).max(100);
const uang = z.coerce.number().int().min(0).max(1e9), qty = z.coerce.number().int().min(1).max(10000);
const optId = z.preprocess(v => (v === '' || v === 'all' || v === undefined ? null : v), id.nullable().default(null));
const optPct = z.preprocess(v => (v === '' || v === null || v === undefined ? null : v), z.coerce.number().min(0).max(100).nullable().default(null));
const base = { clientId: z.string().min(8).max(60), at: z.coerce.date(), branchId: id.optional() };
const metode = z.enum(['cash', 'qris', 'grab']);
const S = {
  sale: z.object({ ...base, shiftId: z.string(), metode, platformId: optId.optional(), items: z.array(z.object({ productId: id, qty, harga: uang })).min(1) }),
  edit: z.object({ metode, platformId: optId.optional(), items: z.array(z.object({ productId: id, qty })).min(1) }),
  expense: z.object({ ...base, shiftId: z.string(), kategori: z.enum(['bahan', 'operasional', 'gaji', 'tabungan']), keterangan: text, jumlah: uang }),
  open: z.object({ ...base, dibawa: uang, kasAwal: uang }),
  close: z.object({ clientId: z.string(), at: z.coerce.date(), sisa: uang, rusak: uang, kasAkhir: uang }),
  branches: z.object({ nama: text, alamat: z.string().max(200).default(''), grabPct: optPct, aktif: z.boolean().default(true) }),
  products: z.object({ nama: text, harga: uang, aktif: z.boolean().default(true) }),
  platforms: z.object({ nama: text, pct: z.coerce.number().min(0).max(100).default(0), branchId: optId, aktif: z.boolean().default(true) }),
  users: z.object({ nama: text, username: text, password: z.string().min(6).optional(), branchId: id, aktif: z.boolean().default(true) }),
  capital: z.object({ branchId: id, jumlah: uang, keterangan: z.string().max(100).default('') })
};
const defaultGrabPct = Number(GRAB_FEE_PCT) || 0;
const meInfo = async u => {
  const b = u.branchId ? await Branch.findById(u.branchId).select('nama').lean() : null;
  return { id: u.id, nama: u.nama, role: u.role, branchId: u.branchId, branchNama: b?.nama || null, defaultGrabPct };
};
const isOwner = req => req.user.role === 'owner';
const owner = (req, res, next) => isOwner(req) ? next() : res.status(403).json({ error: 'Khusus owner' });
const log = (req, aksi, target, sebelum, sesudah) => Audit.create({ userId: req.user._id, aksi, target: String(target), sebelum, sesudah });
// cabang karyawan selalu diambil dari sesi, bukan dari isian
const branchOf = async (req, b) => {
  const x = isOwner(req) ? b.branchId : req.user.branchId;
  return (x && await Branch.exists({ _id: x, aktif: true })) ? x : fail(400, 'Cabang tidak valid');
};
const wibDay = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);

const tries = new Map();
app.post('/auth/login', async (req, res) => {
  const { username, password } = z.object({ username: text, password: z.string().max(100) }).parse(req.body);
  const key = req.ip + username, now = Date.now();
  let t = tries.get(key); if (!t || t.until < now) t = { n: 0, until: now + 15 * 60e3 };
  if (t.n >= 5) fail(429, 'Terlalu banyak percobaan, tunggu 15 menit');
  const u = await User.findOne({ username, aktif: true });
  if (!u || !await bcrypt.compare(password, u.passwordHash)) { t.n++; tries.set(key, t); fail(401, 'Username atau password salah'); }
  tries.delete(key);
  const info = await meInfo(u);
  req.session.regenerate(() => { req.session.uid = u.id; res.json(info); });
});
const api = express.Router();
app.use(['/auth', '/sales', '/expenses', '/shifts', '/reports', '/branches', '/products', '/platforms', '/users', '/capital'], async (req, res, next) => {
  req.user = req.session.uid && await User.findOne({ _id: req.session.uid, aktif: true });
  req.user ? next() : res.status(401).json({ error: 'Silakan login' });
});
app.use(api);
api.post('/auth/logout', (req, res) => req.session.destroy(() => res.json({})));
api.get('/auth/me', async (req, res) => res.json(await meInfo(req.user)));

api.post('/shifts/open', async (req, res) => {
  const b = S.open.parse(req.body), mine = { clientId: b.clientId, userId: req.user._id };
  if (!await Shift.exists(mine)) await Shift.create({ ...b, ...mine, branchId: await branchOf(req, b) });
  res.json({ ok: true });
});
api.post('/shifts/close', async (req, res) => {
  const b = S.close.parse(req.body), s = await Shift.findOne({ clientId: b.clientId, userId: req.user._id }) || fail(400, 'Shift tidak ditemukan');
  if (!s.closedAt) { s.set({ sisa: b.sisa, rusak: b.rusak, kasAkhir: b.kasAkhir, closedAt: b.at }); await s.save(); }
  res.json({ ok: true });
});

const dayStr = z.string().regex(/^\d{4}-\d\d-\d\d$/);
const buildDateRange = ({ dari, sampai }) => {
  const at = {};
  if (dari) at.$gte = new Date(dayStr.parse(dari) + 'T00:00:00+07:00');
  if (sampai) at.$lte = new Date(dayStr.parse(sampai) + 'T23:59:59.999+07:00');
  return Object.keys(at).length ? at : null;
};

const history = (Model, kind) => async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  let q;
  if (!isOwner(req)) {
    q = { userId: req.user._id, branchId: req.user.branchId, at: { $gte: new Date(wibDay() + 'T00:00:00+07:00') } };
  } else {
    q = {};
    const at = buildDateRange(req.query);
    if (at) q.at = at;
    if (req.query.branchId) q.branchId = id.parse(req.query.branchId);
    if (kind === 'sales' && req.query.metode) q.metode = metode.parse(req.query.metode);
    if (kind === 'expenses' && req.query.kategori) q.kategori = z.enum(['bahan', 'operasional', 'gaji', 'tabungan']).parse(req.query.kategori);
  }
  res.json(await Model.find(q).sort('-at').skip((page - 1) * 50).limit(50));
};
api.get('/sales', history(Sale, 'sales'));
api.get('/expenses', history(Expense, 'expenses'));

async function priced(items) {
  return Promise.all(items.map(async i => {
    const p = await Product.findById(i.productId) || fail(400, 'Produk tidak ditemukan');
    return { productId: p._id, nama: p.nama, qty: i.qty, harga: i.harga ?? p.harga, beda: i.harga !== undefined && i.harga !== p.harga };
  }));
}
async function calcTotals(items, m, branchId, platformId) {
  const total = items.reduce((a, i) => a + i.qty * i.harga, 0);
  if (m !== 'grab') return { total, potongan: 0, potonganPct: 0, platform: null, platformId: null };
  if (platformId) {
    const pf = await Platform.findById(platformId).lean();
    if (pf && (!pf.branchId || String(pf.branchId) === String(branchId))) {
      return { total, potongan: Math.round(total * pf.pct / 100), potonganPct: pf.pct, platform: pf.nama, platformId: pf._id };
    }
  }
  const br = branchId ? await Branch.findById(branchId).select('grabPct').lean() : null;
  const pct = br?.grabPct ?? defaultGrabPct;
  return { total, potongan: Math.round(total * pct / 100), potonganPct: pct, platform: 'Grab', platformId: null };
}
const once = async (Model, data) => { try { await Model.create(data); } catch (e) { if (e.code !== 11000) throw e; } };

api.post('/sales', async (req, res) => {
  const b = S.sale.parse(req.body);
  if (!await Sale.exists({ clientId: b.clientId })) {
    const branchId = await branchOf(req, b);
    const items = await priced(b.items);
    const sums = await calcTotals(items, b.metode, branchId, b.platformId);
    await once(Sale, { ...b, ...sums, items, hargaBeda: items.some(i => i.beda), userId: req.user._id, branchId });
  }
  res.json({ ok: true });
});
api.put('/sales/:id', owner, async (req, res) => {
  const b = S.edit.parse(req.body), s = await Sale.findById(req.params.id) || fail(404, 'Tidak ditemukan');
  const lama = s.toObject();
  // harga saat dijual dipertahankan
  const items = (await priced(b.items)).map(i => ({ ...i, harga: lama.items.find(o => String(o.productId) === String(i.productId))?.harga ?? i.harga }));
  const pfId = b.metode === 'grab' ? (b.platformId !== undefined ? b.platformId : lama.platformId) : null;
  const sums = await calcTotals(items, b.metode, s.branchId, pfId);
  s.set({ items, metode: b.metode, ...sums }); await s.save();
  await log(req, 'ubah penjualan', s.id, lama, s.toObject()); res.json({ ok: true });
});
const status = (from, to, filter = () => ({})) => async (req, res) => {
  const old = await Sale.findOneAndUpdate({ _id: req.params.id, status: { $in: from }, ...filter(req) }, { status: to(req) });
  if (old) await log(req, 'status penjualan', old.id, { status: old.status }, { status: to(req) });
  res.json({ ok: true });
};
api.post('/sales/:id/void', owner, status(['ok', 'minta-batal'], req => req.body?.tolak ? 'ok' : 'batal'));
api.post('/sales/:id/void-request', status(['ok'], () => 'minta-batal', req => ({ userId: req.user._id })));
api.post('/expenses', async (req, res) => {
  const b = S.expense.parse(req.body);
  if (!await Expense.exists({ clientId: b.clientId })) await once(Expense, { ...b, userId: req.user._id, branchId: await branchOf(req, b) });
  res.json({ ok: true });
});

// data induk: CRUD owner (hapus = nonaktif); karyawan hanya membaca produk & platform cabangnya
api.get('/products', async (req, res) => res.json(await Product.find(isOwner(req) ? {} : { aktif: true }).sort('nama')));
api.get('/platforms', async (req, res) => {
  const q = isOwner(req) ? {} : { aktif: true, $or: [{ branchId: null }, { branchId: req.user.branchId }] };
  res.json(await Platform.find(q).sort('nama'));
});
for (const [name, Model] of [['branches', Branch], ['products', Product], ['platforms', Platform], ['users', User]]) {
  const scope = name === 'users' ? { role: 'karyawan' } : {};
  const prepare = async (body, create) => {
    const d = S[name].parse(body);
    if (name === 'platforms' && d.branchId && !await Branch.exists({ _id: d.branchId })) fail(400, 'Cabang tidak valid');
    if (name !== 'users') return d;
    const { password, ...rest } = d;
    if (create && !password) fail(400, 'Password wajib diisi');
    return { ...rest, role: 'karyawan', ...(password && { passwordHash: await bcrypt.hash(password, 10) }) };
  };
  const clean = x => { const { passwordHash, ...o } = x.toObject(); return o; };
  const save = async (req, res, patch) => {
    const x = await Model.findOne({ _id: req.params.id, ...scope }) || fail(404, 'Tidak ditemukan');
    const lama = clean(x); x.set(patch); await x.save();
    await log(req, 'ubah ' + name, x.id, lama, clean(x)); res.json(clean(x));
  };
  if (name !== 'products' && name !== 'platforms') api.get('/' + name, owner, async (req, res) => res.json((await Model.find(scope).sort('nama')).map(clean)));
  api.post('/' + name, owner, async (req, res) => { const x = await Model.create(await prepare(req.body, true)); await log(req, 'tambah ' + name, x.id, null, clean(x)); res.json(clean(x)); });
  api.put(`/${name}/:id`, owner, async (req, res) => save(req, res, await prepare(req.body)));
  api.delete(`/${name}/:id`, owner, (req, res) => save(req, res, { aktif: false }));
}
api.post('/capital', owner, async (req, res) => { const c = await Capital.create({ ...S.capital.parse(req.body), at: new Date() }); await log(req, 'modal', c.id, null, c.toObject()); res.json({ ok: true }); });

async function report({ dari, sampai, branchId }) {
  const day = z.string().regex(/^\d{4}-\d\d-\d\d$/);
  const q = { at: { $gte: new Date(day.parse(dari) + 'T00:00:00+07:00'), $lte: new Date(day.parse(sampai) + 'T23:59:59.999+07:00') } };
  if (branchId) q.branchId = id.parse(branchId);
  const [sales, expenses, shifts, capital, branches] = await Promise.all([...[Sale, Expense, Shift, Capital].map(M => M.find(q).sort('-at').lean()), Branch.find().lean()]);
  const rows = {};
  for (const b of branches) if (!branchId || String(b._id) === branchId) rows[b._id] = { cabang: b.nama, grabPct: b.grabPct ?? defaultGrabPct, terjual: 0, omzet: 0, potongan: 0, bahan: 0, operasional: 0, gaji: 0, laba: 0, tabungan: 0, modal: 0, terakhirKirim: null };
  for (const s of sales) if (s.status !== 'batal' && rows[s.branchId]) { const r = rows[s.branchId]; r.omzet += s.total; r.potongan += s.potongan; r.terjual += s.items.reduce((a, i) => a + i.qty, 0); }
  for (const e of expenses) if (rows[e.branchId]) rows[e.branchId][e.kategori] += e.jumlah;
  for (const c of capital) if (rows[c.branchId]) rows[c.branchId].modal += c.jumlah;
  for (const M of [Sale, Expense, Shift]) for (const x of await M.aggregate([{ $group: { _id: '$branchId', t: { $max: '$updatedAt' } } }]))
    if (rows[x._id] && !(rows[x._id].terakhirKirim > x.t)) rows[x._id].terakhirKirim = x.t;
  for (const r of Object.values(rows)) r.laba = r.omzet - r.potongan - r.bahan - r.operasional - r.gaji;
  const closing = await Promise.all(shifts.map(async s => {
    const [cash, out] = await Promise.all([Sale.find({ shiftId: s.clientId, metode: 'cash', status: { $ne: 'batal' } }), Expense.find({ shiftId: s.clientId })]);
    const harus = s.kasAwal + cash.reduce((a, x) => a + x.total, 0) - out.reduce((a, x) => a + x.jumlah, 0);
    return { ...s, cabang: rows[s.branchId]?.cabang, selisih: s.closedAt ? s.kasAkhir - harus : null };
  }));
  return { rows: Object.values(rows), shifts: closing, sales, expenses };
}
api.get('/reports/summary', owner, async (req, res) => { const { rows, shifts } = await report(req.query); res.json({ rows, shifts }); });
api.get('/reports/transactions', owner, async (req, res) => {
  const baseQ = {};
  const at = buildDateRange(req.query);
  if (at) baseQ.at = at;
  if (req.query.branchId) baseQ.branchId = id.parse(req.query.branchId);

  const saleQ = { ...baseQ };
  if (req.query.metode) saleQ.metode = metode.parse(req.query.metode);
  const expQ = { ...baseQ };
  if (req.query.kategori) expQ.kategori = z.enum(['bahan', 'operasional', 'gaji', 'tabungan']).parse(req.query.kategori);

  const [sales, expenses] = await Promise.all([
    Sale.find(saleQ).select('items total potongan metode platform status').lean(),
    Expense.find(expQ).select('kategori keterangan jumlah').lean()
  ]);

  const variantsMap = {};
  const methodsMap = {};
  let sCount = 0, voidCount = 0, totalOmzet = 0, totalPotongan = 0, totalQty = 0;

  for (const s of sales) {
    if (s.status === 'batal') { voidCount++; continue; }
    sCount++;
    totalOmzet += s.total || 0;
    totalPotongan += s.potongan || 0;
    const mLabel = s.metode === 'grab' && s.platform ? s.platform : s.metode === 'cash' ? 'Cash' : s.metode === 'qris' ? 'QRIS' : 'Grab';
    if (!methodsMap[mLabel]) methodsMap[mLabel] = { label: mLabel, metode: s.metode, count: 0, total: 0, potongan: 0 };
    methodsMap[mLabel].count++;
    methodsMap[mLabel].total += s.total || 0;
    methodsMap[mLabel].potongan += s.potongan || 0;
    for (const it of s.items || []) {
      const name = (it.nama || 'Produk').trim();
      const key = name.toLowerCase();
      if (!variantsMap[key]) variantsMap[key] = { nama: name, qty: 0, total: 0 };
      variantsMap[key].qty += it.qty || 0;
      variantsMap[key].total += (it.qty || 0) * (it.harga || 0);
      totalQty += it.qty || 0;
    }
  }

  const catMap = {};
  const itemMap = {};
  let eCount = 0, eTotal = 0;
  for (const e of expenses) {
    eCount++;
    eTotal += e.jumlah || 0;
    const k = e.kategori || 'operasional';
    if (!catMap[k]) catMap[k] = { kategori: k, count: 0, total: 0 };
    catMap[k].count++;
    catMap[k].total += e.jumlah || 0;

    const ket = (e.keterangan || '-').trim();
    const ik = k + '|' + ket.toLowerCase();
    if (!itemMap[ik]) itemMap[ik] = { keterangan: ket, kategori: k, count: 0, total: 0 };
    itemMap[ik].count++;
    itemMap[ik].total += e.jumlah || 0;
  }

  res.json({
    salesSummary: {
      count: sCount,
      voidCount,
      totalOmzet,
      totalPotongan,
      totalQty,
      variants: Object.values(variantsMap).sort((a, b) => b.qty - a.qty || b.total - a.total),
      byMethod: Object.values(methodsMap).sort((a, b) => b.total - a.total)
    },
    expensesSummary: {
      count: eCount,
      total: eTotal,
      byCategory: Object.values(catMap).sort((a, b) => b.total - a.total),
      byItem: Object.values(itemMap).sort((a, b) => b.total - a.total || b.count - a.count)
    }
  });
});
api.get('/reports/export', owner, async (req, res) => {
  const d = await report(req.query), book = new ExcelJS.Workbook();
  const names = Object.fromEntries((await Branch.find()).map(b => [b.id, b.nama]));
  const wib = t => t ? new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '';
  const sheet = (title, cols, rows) => { const s = book.addWorksheet(title); s.addRow(cols).font = { bold: true }; s.addRows(rows); s.columns.forEach(c => c.width = 18); };
  const keys = ['cabang', 'terjual', 'omzet', 'potongan', 'bahan', 'operasional', 'gaji', 'laba', 'tabungan', 'modal'];
  sheet('Ringkasan', keys, d.rows.map(r => keys.map(k => r[k])));
  sheet('Penjualan', ['waktu', 'cabang', 'item', 'total', 'metode', 'platform', 'potongan', 'status'], d.sales.map(s => [wib(s.at), names[s.branchId], s.items.map(i => `${i.nama} x${i.qty}`).join(', '), s.total, s.metode, s.platform || '-', s.potongan || 0, s.status]));
  sheet('Pengeluaran', ['waktu', 'cabang', 'kategori', 'keterangan', 'jumlah'], d.expenses.map(e => [wib(e.at), names[e.branchId], e.kategori, e.keterangan, e.jumlah]));
  sheet('Shift', ['waktu', 'cabang', 'dibawa', 'sisa', 'rusak', 'selisih'], d.shifts.map(s => [wib(s.at), s.cabang, s.dibawa, s.sisa, s.rusak, s.selisih]));
  res.attachment('laporan-donat57.xlsx'); await book.xlsx.write(res); res.end();
});
app.use((err, req, res, next) => {
  const code = err.status || (err instanceof z.ZodError || ['ValidationError', 'CastError'].includes(err.name) || err.code === 11000 ? 400 : 500);
  if (code === 500) console.error(err);
  res.status(code).json({ error: code === 500 ? 'Kesalahan server' : err instanceof z.ZodError ? 'Isian tidak valid: ' + err.issues[0].path.join('.') : err.code === 11000 ? 'Data sudah ada' : err.message });
});
if (!VERCEL) {
  connectDB()
    .then(() => app.listen(PORT, () => console.log('http://localhost:' + PORT)))
    .catch(err => { console.error(err); process.exit(1); });
}

export default app;
