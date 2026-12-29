import dns from 'node:dns';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Branch, User, Product, Sale, Expense, Shift } from '../models.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

const { MONGO_URL, GRAB_FEE_PCT = 0 } = process.env;
const PREFIX = 'trial30-';
const TRIAL_USER = 'kasir_kasihan';
const TRIAL_PASS = 'donat57trial';
const isClean = process.argv.includes('--clean');

await mongoose.connect(MONGO_URL);

if (isClean) {
  const [s, e, sh, u] = await Promise.all([
    Sale.deleteMany({ clientId: new RegExp('^' + PREFIX) }),
    Expense.deleteMany({ clientId: new RegExp('^' + PREFIX) }),
    Shift.deleteMany({ clientId: new RegExp('^' + PREFIX) }),
    User.deleteOne({ username: TRIAL_USER })
  ]);
  console.log('Data dummy trial30 dibersihkan:', {
    sales: s.deletedCount,
    expenses: e.deletedCount,
    shifts: sh.deletedCount,
    users: u.deletedCount
  });
  await mongoose.disconnect();
  process.exit(0);
}

// Pastikan cabang Kasihan ada
let branch = await Branch.findOne({ nama: 'Kasihan' });
if (!branch) {
  branch = await Branch.create({ nama: 'Kasihan', alamat: '', grabPct: null, aktif: true });
}

// Buat/update akun karyawan trial untuk cabang Kasihan
let user = await User.findOne({ username: TRIAL_USER });
if (!user) {
  user = await User.create({
    nama: 'Kasir Kasihan (Trial)',
    username: TRIAL_USER,
    passwordHash: await bcrypt.hash(TRIAL_PASS, 10),
    role: 'karyawan',
    branchId: branch._id,
    aktif: true
  });
}

// Ambil produk aktif yang ada di DB
const products = await Product.find({ aktif: true }).sort('nama').lean();
if (!products.length) {
  throw new Error('Tidak ada produk aktif di database.');
}
const pBiasa = products.find(p => /biasa/i.test(p.nama)) || products[0];
const pCoklat = products.find(p => /coklat|cokelat/i.test(p.nama)) || products[1] || products[0];

const grabPct = branch.grabPct ?? (Number(GRAB_FEE_PCT) || 0);

// Bersihkan data trial30 lama sebelum membuat ulang agar tidak duplikat
await Promise.all([
  Sale.deleteMany({ clientId: new RegExp('^' + PREFIX) }),
  Expense.deleteMany({ clientId: new RegExp('^' + PREFIX) }),
  Shift.deleteMany({ clientId: new RegExp('^' + PREFIX) })
]);

// Deterministic pseudo-random helper
const rand = (seed) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};
const roundK = (n) => Math.max(0, Math.round(n / 1000) * 1000);
const wibDate = (ymd, hhmm) => new Date(`${ymd}T${hhmm}:00+07:00`);

const start = new Date('2026-11-29T00:00:00+07:00');
const DAYS = 30; // 2026-11-29 s/d 2026-12-28

const shiftsToInsert = [];
const salesToInsert = [];
const expensesToInsert = [];

let totalOmzet = 0;
let totalPengeluaran = 0;

for (let i = 0; i < DAYS; i++) {
  const d = new Date(start.getTime() + i * 864e5);
  const ymd = new Date(d.getTime() + 7 * 36e5).toISOString().slice(0, 10);
  const isTemplateDay = ymd === '2026-12-28';
  const dow = new Date(d.getTime() + 7 * 36e5).getUTCDay();
  const isWeekend = dow === 0 || dow === 6;

  const r1 = rand(i + 1);
  const r2 = rand(i + 101);
  const r3 = rand(i + 201);
  const factor = isTemplateDay ? 1 : (isWeekend ? 1.12 + r1 * 0.12 : 0.85 + r1 * 0.22);

  // Template: Bawa 386+70+24 = 480, Sisa 6
  const dibawa = isTemplateDay ? 480 : Math.round((480 * factor) / 10) * 10;
  const sisa = isTemplateDay ? 6 : Math.round(r2 * 18);
  const rusak = isTemplateDay ? 0 : (r3 > 0.72 ? Math.round(1 + r2 * 4) : 0);

  // Template penjualan: Cash 672k, QRIS 156k, Grab 20k (total 848k)
  const cashTotal = isTemplateDay ? 672000 : Math.round((672000 * factor) / 3000) * 3000;
  const qrisTotal = isTemplateDay ? 156000 : Math.round((156000 * (0.85 + r2 * 0.35)) / 3000) * 3000;
  const grabTotal = isTemplateDay ? 20000 : (r3 > 0.2 ? roundK(15000 + r3 * 35000) : 0);

  // Template pengeluaran (total 317k dari rincian item):
  // Jajan 10k, Bayaran 120k, Nabung 30k, Kentang 80k, Tsani 50k, BBM 12k, Tepung 11k, Plastik 4k
  const dayExpenses = isTemplateDay
    ? [
        { kategori: 'operasional', keterangan: 'Jajan', jumlah: 10000, hhmm: '10:30' },
        { kategori: 'gaji', keterangan: 'Bayaran', jumlah: 120000, hhmm: '16:40' },
        { kategori: 'tabungan', keterangan: 'Nabung', jumlah: 30000, hhmm: '16:45' },
        { kategori: 'bahan', keterangan: 'Kentang', jumlah: 80000, hhmm: '07:20' },
        { kategori: 'operasional', keterangan: 'Tsani', jumlah: 50000, hhmm: '13:15' },
        { kategori: 'operasional', keterangan: 'BBM', jumlah: 12000, hhmm: '08:05' },
        { kategori: 'bahan', keterangan: 'Tepung', jumlah: 11000, hhmm: '07:25' },
        { kategori: 'bahan', keterangan: 'Plastik', jumlah: 4000, hhmm: '07:30' }
      ]
    : [
        { kategori: 'operasional', keterangan: 'Jajan', jumlah: roundK(8000 + r1 * 8000), hhmm: '10:30' },
        { kategori: 'gaji', keterangan: 'Bayaran', jumlah: 120000, hhmm: '16:40' },
        { kategori: 'tabungan', keterangan: 'Nabung', jumlah: 30000, hhmm: '16:45' },
        { kategori: 'bahan', keterangan: 'Kentang', jumlah: roundK(70000 + r2 * 25000), hhmm: '07:20' },
        { kategori: 'operasional', keterangan: 'Tsani', jumlah: roundK(45000 + r3 * 15000), hhmm: '13:15' },
        { kategori: 'operasional', keterangan: 'BBM', jumlah: roundK(10000 + r1 * 10000), hhmm: '08:05' },
        { kategori: 'bahan', keterangan: 'Tepung', jumlah: roundK(10000 + r2 * 10000), hhmm: '07:25' },
        { kategori: 'bahan', keterangan: 'Plastik', jumlah: r3 > 0.4 ? 4000 : 8000, hhmm: '07:30' }
      ];

  const expSum = dayExpenses.reduce((a, x) => a + x.jumlah, 0);
  const kasAwal = 200000;
  // Selisih kas kecil pada 2 hari agar tampilan selisih di Shift & Stok ikut terlihat
  const variance = isTemplateDay ? 0 : (i === 11 ? -5000 : i === 22 ? 5000 : 0);
  const kasAkhir = kasAwal + cashTotal - expSum + variance;
  const shiftClientId = `${PREFIX}sh-${ymd}`;

  shiftsToInsert.push({
    clientId: shiftClientId,
    branchId: branch._id,
    userId: user._id,
    at: wibDate(ymd, '07:00'),
    dibawa,
    sisa,
    rusak,
    kasAwal,
    kasAkhir,
    closedAt: wibDate(ymd, '17:00')
  });

  // Bagi penjualan Cash menjadi 2 transaksi agar terlihat natural
  const cashQtyTotal = Math.round(cashTotal / 3000);
  const cashQty1 = Math.ceil(cashQtyTotal * 0.55);
  const cashQty2 = cashQtyTotal - cashQty1;
  const makeItems = (qty) => {
    const q1 = Math.ceil(qty * 0.6);
    const q2 = qty - q1;
    const arr = [{ productId: pBiasa._id, nama: pBiasa.nama, qty: q1, harga: pBiasa.harga }];
    if (q2 > 0) arr.push({ productId: pCoklat._id, nama: pCoklat.nama, qty: q2, harga: pCoklat.harga });
    return arr;
  };

  salesToInsert.push({
    clientId: `${PREFIX}sl-${ymd}-c1`,
    shiftId: shiftClientId,
    branchId: branch._id,
    userId: user._id,
    at: wibDate(ymd, '09:30'),
    items: makeItems(cashQty1),
    total: cashQty1 * 3000,
    potongan: 0,
    potonganPct: 0,
    hargaBeda: false,
    metode: 'cash',
    platformId: null,
    platform: null,
    status: 'ok'
  });

  if (cashQty2 > 0) {
    salesToInsert.push({
      clientId: `${PREFIX}sl-${ymd}-c2`,
      shiftId: shiftClientId,
      branchId: branch._id,
      userId: user._id,
      at: wibDate(ymd, '14:15'),
      items: makeItems(cashQty2),
      total: cashQty2 * 3000,
      potongan: 0,
      potonganPct: 0,
      hargaBeda: false,
      metode: 'cash',
      platformId: null,
      platform: null,
      status: 'ok'
    });
  }

  // Penjualan QRIS
  const qrisQty = Math.round(qrisTotal / 3000);
  salesToInsert.push({
    clientId: `${PREFIX}sl-${ymd}-q1`,
    shiftId: shiftClientId,
    branchId: branch._id,
    userId: user._id,
    at: wibDate(ymd, '12:10'),
    items: makeItems(qrisQty),
    total: qrisQty * 3000,
    potongan: 0,
    potonganPct: 0,
    hargaBeda: false,
    metode: 'qris',
    platformId: null,
    platform: null,
    status: 'ok'
  });

  // Penjualan Grab
  if (grabTotal > 0) {
    salesToInsert.push({
      clientId: `${PREFIX}sl-${ymd}-g1`,
      shiftId: shiftClientId,
      branchId: branch._id,
      userId: user._id,
      at: wibDate(ymd, '15:20'),
      items: [{ productId: pBiasa._id, nama: 'Paket Grab', qty: 1, harga: grabTotal }],
      total: grabTotal,
      potongan: Math.round(grabTotal * grabPct / 100),
      potonganPct: grabPct,
      hargaBeda: false,
      metode: 'grab',
      platformId: null,
      platform: 'Grab',
      status: 'ok'
    });
  }

  dayExpenses.forEach((ex, idx) => {
    expensesToInsert.push({
      clientId: `${PREFIX}ex-${ymd}-${idx}`,
      shiftId: shiftClientId,
      branchId: branch._id,
      userId: user._id,
      at: wibDate(ymd, ex.hhmm),
      kategori: ex.kategori,
      keterangan: ex.keterangan,
      jumlah: ex.jumlah
    });
  });

  totalOmzet += cashTotal + qrisTotal + grabTotal;
  totalPengeluaran += expSum;
}

await Promise.all([
  Shift.insertMany(shiftsToInsert),
  Sale.insertMany(salesToInsert),
  Expense.insertMany(expensesToInsert)
]);

console.log('Trial 30 hari selesai!', {
  cabang: branch.nama,
  akun: `${TRIAL_USER} / ${TRIAL_PASS}`,
  periode: '2026-11-29 s/d 2026-12-28',
  shifts: shiftsToInsert.length,
  sales: salesToInsert.length,
  expenses: expensesToInsert.length,
  totalOmzet,
  totalPengeluaran,
  grabPct
});

await mongoose.disconnect();
