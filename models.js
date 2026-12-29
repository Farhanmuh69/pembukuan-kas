import mongoose from 'mongoose';
const { Schema, model } = mongoose, ref = Schema.Types.ObjectId;
const money = { type: Number, min: 0, default: 0, validate: Number.isInteger };
const uid = { type: String, required: true, unique: true };
const make = (name, def) => model(name, new Schema(def, { timestamps: true }));

export const User = make('User', { nama: String, username: { type: String, unique: true, required: true }, passwordHash: String, role: { type: String, enum: ['owner', 'karyawan'] }, branchId: ref, aktif: { type: Boolean, default: true } });
export const Branch = make('Branch', { nama: { type: String, required: true }, alamat: String, grabPct: { type: Number, min: 0, max: 100, default: null }, aktif: { type: Boolean, default: true } });
export const Product = make('Product', { nama: { type: String, required: true }, harga: money, aktif: { type: Boolean, default: true } });
export const Platform = make('Platform', { nama: { type: String, required: true }, pct: { type: Number, min: 0, max: 100, default: 0 }, branchId: { type: ref, default: null }, aktif: { type: Boolean, default: true } });
export const Sale = make('Sale', {
  clientId: uid, shiftId: String, branchId: { type: ref, index: true }, userId: ref, at: { type: Date, index: true },
  items: [{ _id: false, productId: ref, nama: String, qty: money, harga: money }],
  total: money, potongan: money, potonganPct: { type: Number, min: 0, max: 100, default: 0 }, hargaBeda: Boolean,
  metode: { type: String, enum: ['cash', 'qris', 'grab'] },
  platformId: { type: ref, default: null },
  platform: { type: String, default: null },
  status: { type: String, default: 'ok', enum: ['ok', 'minta-batal', 'batal'] }
});
export const Expense = make('Expense', { clientId: uid, shiftId: String, branchId: { type: ref, index: true }, userId: ref, at: { type: Date, index: true }, kategori: { type: String, enum: ['bahan', 'operasional', 'gaji', 'tabungan'] }, keterangan: String, jumlah: money });
export const Shift = make('Shift', { clientId: uid, branchId: ref, userId: ref, at: { type: Date, index: true }, dibawa: money, sisa: money, rusak: money, kasAwal: money, kasAkhir: money, closedAt: Date });
export const Capital = make('Capital', { branchId: ref, at: Date, jumlah: money, keterangan: String });
export const Audit = make('Audit', { userId: ref, aksi: String, target: String, sebelum: Schema.Types.Mixed, sesudah: Schema.Types.Mixed });
