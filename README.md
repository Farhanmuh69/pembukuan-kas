# Donat 57 (Node.js, Express, MongoDB, Preact)

## Menjalankan
Butuh Node.js 20.6+ dan MongoDB (lokal atau Atlas).
1. `npm install`
2. Salin `.env.example` menjadi `.env`, isi nilainya.
3. `npm run seed`
4. `npm run build`
5. `npm start`, buka http://localhost:3000

Owner: Dashboard → tambah cabang, produk, akun karyawan.
Produksi wajib HTTPS dan NODE_ENV=production.

## Backup otomatis
Crontab (tiap jam 23.00): `0 23 * * * /path/donat57/scripts/backup.sh`
Uji pulihkan ke database percobaan: `mongorestore --uri=URL_PERCOBAAN --gzip --archive=backup/NAMA.gz`

## Uji sebelum dipakai
- Karyawan membuka /reports/summary harus ditolak (403).
- Karyawan cabang A tidak bisa membaca atau mengisi data cabang B.
- Tombol simpan ditekan dua kali: tidak ada transaksi ganda.
- Login salah 5 kali diblokir 15 menit.
- HP Android RAM 2 GB: 20 transaksi dalam mode pesawat, tutup aplikasi, nyalakan internet, tepat 20 masuk.
- Backup berhasil dipulihkan.
