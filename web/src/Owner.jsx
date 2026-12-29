import { useState, useEffect, useMemo } from 'preact/hooks';
import { api, rp, todayWib, wibDateTime } from './lib';
import { Icon } from './Icons';
import { EditSaleModal } from './EditSaleModal';

const METODE_LABELS = { cash: 'Cash', qris: 'QRIS', grab: 'Grab' };
const KATEGORI_LABELS = {
  bahan: 'Belanja bahan',
  operasional: 'Operasional',
  gaji: 'Gaji',
  tabungan: 'Tabungan'
};
const STATUS_INFO = {
  ok: { label: 'Selesai', cls: 'badge-success' },
  'minta-batal': { label: 'Minta batal', cls: 'badge-warning' },
  batal: { label: 'Batal', cls: 'badge-offline' }
};
const NAV_ITEMS = [
  ['dashboard', 'Dashboard', 'dashboard'],
  ['shift', 'Shift & Stok', 'box'],
  ['transaksi', 'Transaksi', 'receipt'],
  ['kelola', 'Kelola & Modal', 'store']
];
const SUMMARY_KEYS = ['terjual', 'omzet', 'potongan', 'bahan', 'operasional', 'gaji', 'laba', 'tabungan', 'modal'];
const SUMMARY_LABELS = {
  terjual: 'Terjual',
  omzet: 'Omzet',
  potongan: 'Potongan',
  bahan: 'Bahan',
  operasional: 'Operasional',
  gaji: 'Gaji',
  laba: 'Laba',
  tabungan: 'Tabungan',
  modal: 'Modal'
};

export default function Owner({ me, syncBadge, online, onSync, onKasir, onLogout, showToast }) {
  const today = todayWib();
  const [section, setSection] = useState('dashboard');
  const [f, setF] = useState({ dari: today.slice(0, 8) + '01', sampai: today, branchId: '' });
  const [kelolaBranch, setKelolaBranch] = useState('all');

  const [rep, setRep] = useState(null);
  const [repState, setRepState] = useState('loading');
  const [repErr, setRepErr] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  const [data, setData] = useState({ branches: [], products: [], platforms: [], users: [] });
  const [masterState, setMasterState] = useState('loading');
  const [masterErr, setMasterErr] = useState('');

  const [tx, setTx] = useState(null);
  const [txSummary, setTxSummary] = useState(null);
  const [txTab, setTxTab] = useState('sales');
  const [txMetode, setTxMetode] = useState('');
  const [txKategori, setTxKategori] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txState, setTxState] = useState('idle');
  const [txErr, setTxErr] = useState('');

  // modal: { type: 'branch' | 'product' | 'user' | 'capital' | 'reset', item?: obj } | null
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [editingSale, setEditingSale] = useState(null);
  const [confirmVoid, setConfirmVoid] = useState(null);

  const query = new URLSearchParams(f).toString();
  const branchMap = useMemo(() => Object.fromEntries(data.branches.map(b => [b._id, b.nama])), [data.branches]);

  const loadMaster = async () => {
    setMasterState(prev => data.branches.length ? prev : 'loading');
    setMasterErr('');
    try {
      const [branches, products, platforms, users] = await Promise.all([
        api('/branches'), api('/products'), api('/platforms'), api('/users')
      ]);
      setData({ branches, products, platforms, users });
      setMasterState('ok');
      setLastUpdated(new Date());
    } catch (e) {
      setMasterErr(e.message);
      setMasterState('error');
    }
  };

  const loadReport = async () => {
    setRepState(prev => rep ? prev : 'loading');
    setRepErr('');
    try {
      const res = await api('/reports/summary?' + query);
      setRep(res);
      setRepState('ok');
      setLastUpdated(new Date());
    } catch (e) {
      setRepErr(e.message);
      setRepState('error');
    }
  };

  const txQuery = useMemo(() => {
    const p = new URLSearchParams(f);
    if (txMetode) p.set('metode', txMetode);
    if (txKategori) p.set('kategori', txKategori);
    return p.toString();
  }, [f, txMetode, txKategori]);

  const loadTx = async (p = txPage) => {
    setTxState('loading'); setTxErr('');
    try {
      const sParams = new URLSearchParams({ ...f, page: String(p) });
      if (txMetode) sParams.set('metode', txMetode);
      const eParams = new URLSearchParams({ ...f, page: String(p) });
      if (txKategori) eParams.set('kategori', txKategori);
      const [s, x, sum] = await Promise.all([
        api('/sales?' + sParams.toString()),
        api('/expenses?' + eParams.toString()),
        api('/reports/transactions?' + txQuery)
      ]);
      setTx({ s, x });
      setTxSummary(sum);
      setTxPage(p);
      setTxState('ok');
      setLastUpdated(new Date());
    } catch (e) {
      setTxErr(e.message);
      setTxState('error');
    }
  };

  useEffect(() => { loadMaster(); }, []);
  useEffect(() => { loadReport(); }, [query]);
  useEffect(() => {
    if (section === 'transaksi') loadTx(1);
  }, [section, txQuery]);

  const openModal = (type, item = null) => {
    setFormErr('');
    setModal({ type, item });
  };
  const closeModal = () => {
    if (saving) return;
    setModal(null);
    setFormErr('');
  };

  const submitMaster = async (e, kind) => {
    e.preventDefault();
    setSaving(true); setFormErr('');
    try {
      const d = Object.fromEntries(new FormData(e.target));
      const old = modal?.item;
      if (kind === 'users' && !d.password) delete d.password;
      if (kind !== 'capital') d.aktif = old ? old.aktif : true;
      await api(`/${kind}${old ? '/' + old._id : ''}`, d, old ? 'PUT' : 'POST');
      setModal(null);
      showToast(kind === 'capital' ? 'Setoran modal tersimpan' : old ? 'Perubahan tersimpan' : 'Data berhasil ditambahkan');
      await Promise.all([loadMaster(), loadReport()]);
    } catch (x) {
      setFormErr(x.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleItem = async (kind, x) => {
    try {
      const d = kind === 'branches'
        ? { nama: x.nama, alamat: x.alamat || '', grabPct: x.grabPct ?? null }
        : kind === 'products'
          ? { nama: x.nama, harga: x.harga }
          : kind === 'platforms'
            ? { nama: x.nama, pct: x.pct, branchId: x.branchId || null }
            : { nama: x.nama, username: x.username, branchId: x.branchId };
      await api(`/${kind}/${x._id}`, { ...d, aktif: !x.aktif }, 'PUT');
      showToast(`Status ${x.nama} diperbarui`);
      await Promise.all([loadMaster(), loadReport()]);
    } catch (e) {
      showToast(e.message);
    }
  };

  const submitResetPassword = async e => {
    e.preventDefault();
    setSaving(true); setFormErr('');
    try {
      const { password } = Object.fromEntries(new FormData(e.target));
      const u = modal.item;
      await api(`/users/${u._id}`, {
        nama: u.nama, username: u.username, branchId: u.branchId, aktif: u.aktif, password
      }, 'PUT');
      setModal(null);
      showToast(`Password ${u.username} berhasil direset`);
    } catch (x) {
      setFormErr(x.message);
    } finally {
      setSaving(false);
    }
  };

  const totals = useMemo(() => {
    const t = Object.fromEntries(SUMMARY_KEYS.map(k => [k, 0]));
    if (rep?.rows) for (const r of rep.rows) for (const k of SUMMARY_KEYS) t[k] += r[k] || 0;
    return t;
  }, [rep]);

  const filteredBranches = kelolaBranch === 'all' ? data.branches : data.branches.filter(b => b._id === kelolaBranch);
  const filteredUsers = kelolaBranch === 'all' ? data.users : data.users.filter(u => String(u.branchId) === kelolaBranch);
  const filteredPlatforms = kelolaBranch === 'all' ? data.platforms : data.platforms.filter(p => !p.branchId || String(p.branchId) === kelolaBranch);

  const selectedBranchLabel = f.branchId ? (branchMap[f.branchId] || 'Cabang terpilih') : 'Semua Cabang';

  const headerMeta = {
    dashboard: { title: 'Dashboard Keuangan', sub: 'Ringkasan penjualan, biaya, dan laba seluruh cabang' },
    shift: { title: 'Rekap Shift & Stok', sub: 'Pantau donat dibawa, sisa, rusak, dan selisih kas per shift' },
    transaksi: { title: 'Semua Transaksi', sub: 'Riwayat penjualan dan pengeluaran seluruh cabang' },
    kelola: { title: 'Kelola Cabang & Akun Karyawan', sub: 'Atur daftar cabang aktif, potongan Grab & platform delivery, produk, serta akun login kasir' }
  }[section];

  return (
    <div class="owner-shell">
      {/* Sidebar */}
      <aside class="owner-sidebar">
        <div class="owner-sidebar-top">
          <div class="owner-brand-row">
            <div style="display:flex;flex-direction:column;">
              <span class="t-brand">Donat 57</span>
              <span class="t-body-sm muted">Panel Owner • {selectedBranchLabel}</span>
            </div>
            <div class="owner-mobile-actions">
              <button type="button" class="btn btn-secondary btn-sm" onClick={onKasir}>Kasir</button>
              <button type="button" class="btn btn-secondary btn-sm text-error" onClick={onLogout}>Keluar</button>
            </div>
          </div>

          <nav class="owner-nav" aria-label="Navigasi Owner">
            {NAV_ITEMS.map(([key, label, ico]) => (
              <button
                key={key}
                type="button"
                class={`owner-nav-btn ${section === key ? 'active' : ''}`}
                onClick={() => setSection(key)}
              >
                <Icon name={ico} size={20} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div class="owner-side-footer">
          <button type="button" class="btn btn-secondary btn-full" onClick={onKasir}>
            <Icon name="pos" size={18} />
            <span>Mode Kasir</span>
          </button>
          <button type="button" class="btn btn-secondary btn-full text-error" onClick={onLogout}>
            <Icon name="logout" size={18} />
            <span>Logout</span>
          </button>
          <div style="padding-top:10px;border-top:1px solid var(--outline-variant);display:flex;flex-direction:column;gap:2px;">
            <span class="t-label-sm muted">Pembaruan terakhir</span>
            <span class="t-mono-sm">{lastUpdated ? wibDateTime(lastUpdated) : '-'}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div class="owner-body">
        <header class="owner-header">
          <div class="owner-header-top">
            <div>
              <h1 class="t-h1">{headerMeta.title}</h1>
              <p class="t-body-sm muted">{headerMeta.sub}</p>
            </div>

            <div class="owner-header-actions">
              {section === 'kelola' ? (
                <>
                  <button type="button" class="btn btn-secondary" onClick={() => openModal('branches')}>
                    <Icon name="addBranch" size={18} />
                    <span>Tambah cabang</span>
                  </button>
                  <button type="button" class="btn btn-secondary" onClick={() => openModal('platforms')}>
                    <Icon name="bike" size={18} />
                    <span>Tambah platform</span>
                  </button>
                  <button type="button" class="btn btn-secondary" onClick={() => openModal('products')}>
                    <Icon name="addProduct" size={18} />
                    <span>Tambah produk</span>
                  </button>
                  <button type="button" class="btn btn-secondary" onClick={() => openModal('capital')}>
                    <Icon name="wallet" size={18} />
                    <span>Setoran modal</span>
                  </button>
                  <button type="button" class="btn btn-primary" onClick={() => openModal('users')}>
                    <Icon name="addUser" size={18} />
                    <span>Tambah akun</span>
                  </button>
                </>
              ) : section === 'transaksi' ? (
                <>
                  <button type="button" class="btn btn-secondary" onClick={() => loadTx(txPage)}>
                    <Icon name="refresh" size={18} />
                    <span>Muat ulang</span>
                  </button>
                  <a class="btn btn-primary" href={'/reports/export?' + query}>
                    <Icon name="download" size={18} />
                    <span>Ekspor Excel</span>
                  </a>
                </>
              ) : (
                <>
                  <button type="button" class="btn btn-secondary" onClick={loadReport}>
                    <Icon name="refresh" size={18} />
                    <span>Muat ulang</span>
                  </button>
                  <a class="btn btn-primary" href={'/reports/export?' + query}>
                    <Icon name="download" size={18} />
                    <span>Ekspor Excel</span>
                  </a>
                </>
              )}
            </div>
          </div>

          <div class="owner-filter-bar">
            {section === 'kelola' ? (
              <div class="owner-filter-group">
                <label class="muted t-label-sm" for="filter-cabang-akun" hidden>Filter per cabang</label>
                <select id="filter-cabang-akun" class="select select-sm" value={kelolaBranch} onChange={e => setKelolaBranch(e.target.value)}>
                  <option value="all">Semua Cabang ({data.branches.length})</option>
                  {data.branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                </select>
              </div>
            ) : section === 'transaksi' ? (
              <div class="owner-filter-group">
                <div class="seg-tabs" role="tablist">
                  <button type="button" role="tab" class={`seg-tab ${txTab === 'sales' ? 'active' : ''}`} onClick={() => { setTxTab('sales'); setTxPage(1); }}>
                    Penjualan {txSummary ? `(${txSummary.salesSummary.count})` : ''}
                  </button>
                  <button type="button" role="tab" class={`seg-tab ${txTab === 'expenses' ? 'active' : ''}`} onClick={() => { setTxTab('expenses'); setTxPage(1); }}>
                    Pengeluaran {txSummary ? `(${txSummary.expensesSummary.count})` : ''}
                  </button>
                </div>
                <input class="input date-input-sm" type="date" aria-label="Dari tanggal" value={f.dari} onChange={e => setF({ ...f, dari: e.target.value })} />
                <span class="t-body-sm muted">s/d</span>
                <input class="input date-input-sm" type="date" aria-label="Sampai tanggal" value={f.sampai} onChange={e => setF({ ...f, sampai: e.target.value })} />
                <select class="select select-sm" aria-label="Filter cabang" value={f.branchId} onChange={e => setF({ ...f, branchId: e.target.value })}>
                  <option value="">Semua Cabang ({data.branches.length})</option>
                  {data.branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                </select>
                {txTab === 'sales' ? (
                  <select class="select select-sm" aria-label="Filter metode" value={txMetode} onChange={e => setTxMetode(e.target.value)}>
                    <option value="">Semua Metode</option>
                    <option value="cash">Cash</option>
                    <option value="qris">QRIS</option>
                    <option value="grab">Grab / Online</option>
                  </select>
                ) : (
                  <select class="select select-sm" aria-label="Filter kategori" value={txKategori} onChange={e => setTxKategori(e.target.value)}>
                    <option value="">Semua Kategori</option>
                    <option value="bahan">Belanja bahan</option>
                    <option value="operasional">Operasional</option>
                    <option value="gaji">Gaji</option>
                    <option value="tabungan">Tabungan</option>
                  </select>
                )}
              </div>
            ) : (
              <div class="owner-filter-group">
                <input class="input date-input-sm" type="date" aria-label="Dari tanggal" value={f.dari} onChange={e => setF({ ...f, dari: e.target.value })} />
                <span class="t-body-sm muted">s/d</span>
                <input class="input date-input-sm" type="date" aria-label="Sampai tanggal" value={f.sampai} onChange={e => setF({ ...f, sampai: e.target.value })} />
                <select class="select select-sm" aria-label="Filter cabang" value={f.branchId} onChange={e => setF({ ...f, branchId: e.target.value })}>
                  <option value="">Semua Cabang ({data.branches.length})</option>
                  {data.branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                </select>
              </div>
            )}

            <button type="button" class={`badge ${syncBadge.cls}`} onClick={onSync}>
              <Icon name={syncBadge.icon} size={14} />
              <span>{syncBadge.label}</span>
            </button>
          </div>
        </header>

        <main class="owner-main">
          {!online && (
            <div class="banner-offline">
              <div class="row-gap">
                <Icon name="cloudOff" size={20} />
                <span class="t-body">Mode offline. Perubahan cabang, produk, dan akun memerlukan koneksi internet.</span>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onClick={() => { loadMaster(); loadReport(); }}>Coba sambung</button>
            </div>
          )}

          {/* === SECTION: DASHBOARD === */}
          {section === 'dashboard' && (
            repState === 'loading' && !rep ? (
              <div style="display:flex;flex-direction:column;gap:16px;">
                <div class="kpi-grid">
                  {[1, 2, 3, 4].map(i => <div key={i} class="skeleton" style="height:86px;" />)}
                </div>
                <div class="skeleton" style="height:260px;" />
              </div>
            ) : repState === 'error' ? (
              <div class="banner-error" style="max-width:560px;">
                <div class="row-gap">
                  <Icon name="alert" size={20} />
                  <h2 class="t-title">Gagal memuat ringkasan laporan</h2>
                </div>
                <p class="t-body">{repErr}</p>
                <button type="button" class="btn btn-danger" style="align-self:flex-start;" onClick={loadReport}>Coba lagi</button>
              </div>
            ) : rep && (
              <>
                <div class="kpi-grid">
                  <div class="kpi-card">
                    <span class="kpi-label">Total Omzet</span>
                    <span class="kpi-val">{rp(totals.omzet)}</span>
                  </div>
                  <div class="kpi-card">
                    <span class="kpi-label">Laba Bersih</span>
                    <span class={`kpi-val ${totals.laba < 0 ? 'text-error' : 'text-success'}`}>{rp(totals.laba)}</span>
                  </div>
                  <div class="kpi-card">
                    <span class="kpi-label">Donat Terjual</span>
                    <span class="kpi-val">{totals.terjual.toLocaleString('id-ID')} pcs</span>
                  </div>
                  <div class="kpi-card">
                    <span class="kpi-label">Total Biaya</span>
                    <span class="kpi-val">{rp(totals.bahan + totals.operasional + totals.gaji + totals.potongan)}</span>
                  </div>
                </div>
                <div class="kpi-grid-3">
                  <div class="kpi-card kpi-card-sub">
                    <span class="kpi-label">Total Belanja</span>
                    <span class="kpi-val">{rp(totals.bahan)}</span>
                  </div>
                  <div class="kpi-card kpi-card-sub">
                    <span class="kpi-label">Total Operasional</span>
                    <span class="kpi-val">{rp(totals.operasional)}</span>
                  </div>
                  <div class="kpi-card kpi-card-sub">
                    <span class="kpi-label">Total Gaji</span>
                    <span class="kpi-val">{rp(totals.gaji)}</span>
                  </div>
                </div>

                <section class="section-block" aria-label="Ringkasan per cabang">
                  <div class="section-head">
                    <h2 class="t-h2">Ringkasan per Cabang</h2>
                    <span class="t-body-sm muted">{rep.rows.length} cabang ditampilkan</span>
                  </div>
                  {!rep.rows.length ? (
                    <div class="empty-state">
                      <Icon name="store" size={32} className="muted" />
                      <h3 class="t-title">Belum ada data cabang</h3>
                      <p class="t-body-sm muted">Tambahkan cabang pertama di menu Kelola &amp; Modal.</p>
                      <button type="button" class="btn btn-primary" onClick={() => setSection('kelola')}>Buka Kelola &amp; Modal</button>
                    </div>
                  ) : (
                    <div class="table-wrap">
                      <table class="table">
                        <thead>
                          <tr>
                            <th>Cabang</th>
                            {SUMMARY_KEYS.map(k => <th key={k} class="text-right">{SUMMARY_LABELS[k]}</th>)}
                            <th>Terakhir kirim</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rep.rows.map(r => (
                            <tr key={r.cabang}>
                              <td class="fw-600">{r.cabang}</td>
                              {SUMMARY_KEYS.map(k => (
                                <td key={k} class={`text-right font-mono ${k === 'laba' ? (r[k] < 0 ? 'text-error fw-700' : 'text-success fw-700') : ''}`}>
                                  {k === 'terjual' ? r[k].toLocaleString('id-ID') : rp(r[k])}
                                </td>
                              ))}
                              <td class="t-mono-sm muted">{wibDateTime(r.terakhirKirim)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td>Total</td>
                            {SUMMARY_KEYS.map(k => (
                              <td key={k} class="text-right font-mono">
                                {k === 'terjual' ? totals[k].toLocaleString('id-ID') : rp(totals[k])}
                              </td>
                            ))}
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )
          )}

          {/* === SECTION: SHIFT & STOK === */}
          {section === 'shift' && (
            <section class="section-block" aria-label="Daftar shift">
              <div class="section-head">
                <h2 class="t-h2">Riwayat Shift &amp; Selisih Kas</h2>
                <span class="t-body-sm muted">{rep ? `${rep.shifts.length} shift tercatat` : ''}</span>
              </div>
              {repState === 'loading' && !rep ? (
                <div class="skeleton" style="height:240px;" />
              ) : rep && !rep.shifts.length ? (
                <div class="empty-state">
                  <Icon name="box" size={32} className="muted" />
                  <h3 class="t-title">Belum ada shift pada periode ini</h3>
                  <p class="t-body-sm muted">Ubah rentang tanggal atau tunggu kasir membuka shift.</p>
                </div>
              ) : rep && (
                <div class="table-wrap">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>Waktu</th>
                        <th>Cabang</th>
                        <th class="text-right">Dibawa</th>
                        <th class="text-right">Sisa</th>
                        <th class="text-right">Rusak</th>
                        <th class="text-right">Selisih Kas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rep.shifts.map(s => (
                        <tr key={s._id}>
                          <td class="t-mono-sm">{wibDateTime(s.at)}</td>
                          <td class="fw-600">{s.cabang || '-'}</td>
                          <td class="text-right font-mono">{s.dibawa}</td>
                          <td class="text-right font-mono">{s.closedAt ? s.sisa : '-'}</td>
                          <td class="text-right font-mono">{s.closedAt ? s.rusak : '-'}</td>
                          <td class="text-right">
                            {s.selisih === null ? (
                              <span class="badge badge-warning">Belum tutup</span>
                            ) : s.selisih === 0 ? (
                              <span class="badge badge-success font-mono">{rp(0)}</span>
                            ) : (
                              <span class={`badge font-mono ${s.selisih < 0 ? 'badge-error' : 'badge-warning'}`}>
                                {s.selisih > 0 ? '+' : ''}{rp(s.selisih)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* === SECTION: TRANSAKSI === */}
          {section === 'transaksi' && (
            <section class="section-block" aria-label="Daftar transaksi" style="gap:20px;">
              {txState === 'loading' && !tx ? (
                <div style="display:flex;flex-direction:column;gap:16px;">
                  <div class="kpi-grid-3" style="margin-top:0;">
                    {[1, 2, 3].map(i => <div key={i} class="skeleton" style="height:82px;" />)}
                  </div>
                  <div class="skeleton" style="height:260px;" />
                </div>
              ) : txState === 'error' ? (
                <div class="banner-error" style="max-width:560px;">
                  <span class="t-body">{txErr}</span>
                  <button type="button" class="btn btn-danger btn-sm" style="align-self:flex-start;" onClick={() => loadTx(txPage)}>Coba lagi</button>
                </div>
              ) : tx && txTab === 'sales' ? (
                <>
                  {txSummary && (
                    <>
                      <div class="kpi-grid-3" style="margin-top:0;">
                        <div class="kpi-card">
                          <span class="kpi-label">Transaksi Berhasil</span>
                          <span class="kpi-val">{txSummary.salesSummary.count.toLocaleString('id-ID')}</span>
                          {txSummary.salesSummary.voidCount > 0 && (
                            <span class="t-body-sm muted">{txSummary.salesSummary.voidCount} dibatalkan</span>
                          )}
                        </div>
                        <div class="kpi-card">
                          <span class="kpi-label">Total Varian Terjual</span>
                          <span class="kpi-val">{txSummary.salesSummary.totalQty.toLocaleString('id-ID')} pcs</span>
                        </div>
                        <div class="kpi-card">
                          <span class="kpi-label">Total Omzet</span>
                          <span class="kpi-val text-success">{rp(txSummary.salesSummary.totalOmzet)}</span>
                          {txSummary.salesSummary.totalPotongan > 0 && (
                            <span class="t-body-sm muted">Potongan: {rp(txSummary.salesSummary.totalPotongan)}</span>
                          )}
                        </div>
                      </div>

                      {txSummary.salesSummary.variants.length > 0 && (
                        <div class="detail-grid">
                          <div class="section-block">
                            <div class="section-head">
                              <h2 class="t-title">Jumlah Varian yang Laku</h2>
                              <span class="t-body-sm muted">{txSummary.salesSummary.variants.length} varian</span>
                            </div>
                            <div class="table-wrap">
                              <table class="table">
                                <thead>
                                  <tr>
                                    <th>Varian</th>
                                    <th class="text-right">Terjual</th>
                                    <th class="text-right">Omzet</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {txSummary.salesSummary.variants.map(v => (
                                    <tr key={v.nama}>
                                      <td class="fw-600">{v.nama}</td>
                                      <td class="text-right font-mono fw-700">{v.qty.toLocaleString('id-ID')} pcs</td>
                                      <td class="text-right font-mono">{rp(v.total)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot>
                                  <tr>
                                    <td>Total</td>
                                    <td class="text-right font-mono">{txSummary.salesSummary.totalQty.toLocaleString('id-ID')} pcs</td>
                                    <td class="text-right font-mono">{rp(txSummary.salesSummary.totalOmzet)}</td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          </div>

                          <div class="section-block">
                            <div class="section-head">
                              <h2 class="t-title">Ringkasan per Metode</h2>
                              <span class="t-body-sm muted">{txSummary.salesSummary.byMethod.length} metode</span>
                            </div>
                            <div class="table-wrap">
                              <table class="table">
                                <thead>
                                  <tr>
                                    <th>Metode / Platform</th>
                                    <th class="text-right">Transaksi</th>
                                    <th class="text-right">Total</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {txSummary.salesSummary.byMethod.map(m => (
                                    <tr key={m.label}>
                                      <td>
                                        <span class="badge badge-neutral">{m.label}</span>
                                        {m.potongan > 0 && <span class="t-mono-sm muted" style="margin-left:6px;">-{rp(m.potongan)}</span>}
                                      </td>
                                      <td class="text-right font-mono">{m.count}</td>
                                      <td class="text-right font-mono fw-700">{rp(m.total)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div class="section-block">
                    <div class="section-head">
                      <h2 class="t-title">Daftar Penjualan</h2>
                      <span class="t-body-sm muted">
                        {tx.s.length} data ditampilkan{txSummary ? ` dari ${txSummary.salesSummary.count + txSummary.salesSummary.voidCount}` : ''}
                      </span>
                    </div>
                    {!tx.s.length ? (
                      <div class="empty-state">
                        <Icon name="receipt" size={32} className="muted" />
                        <h3 class="t-title">Belum ada penjualan</h3>
                        <p class="t-body-sm muted">Tidak ada transaksi penjualan sesuai filter yang dipilih.</p>
                      </div>
                    ) : (
                      <div class="table-wrap">
                        <table class="table">
                          <thead>
                            <tr>
                              <th>Waktu</th>
                              <th>Cabang</th>
                              <th>Item</th>
                              <th>Metode</th>
                              <th class="text-right">Total</th>
                              <th>Status</th>
                              <th class="text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tx.s.map(s => {
                              const st = STATUS_INFO[s.status] || { label: s.status, cls: 'badge-neutral' };
                              return (
                                <tr key={s._id}>
                                  <td class="t-mono-sm">{wibDateTime(s.at)}</td>
                                  <td class="fw-600">{branchMap[s.branchId] || '-'}</td>
                                  <td class="t-body-sm muted" style="max-width:240px;white-space:normal;">
                                    {s.items.map(i => `${i.nama} ×${i.qty}`).join(', ')}
                                  </td>
                                  <td>
                                    <span class="badge badge-neutral">
                                      {s.metode === 'grab' && s.platform ? s.platform : (METODE_LABELS[s.metode] || s.metode)}
                                    </span>
                                    {s.potongan > 0 && <div class="t-mono-sm muted" style="margin-top:2px;">-{rp(s.potongan)}</div>}
                                  </td>
                                  <td class="text-right font-mono fw-700">{rp(s.total)}</td>
                                  <td>
                                    <div class="row-gap" style="gap:4px;">
                                      <span class={`badge ${st.cls}`}>{st.label}</span>
                                      {s.hargaBeda && <span class="badge badge-warning">Harga beda</span>}
                                    </div>
                                  </td>
                                  <td class="text-right">
                                    {s.status !== 'batal' && (
                                      <div class="row-actions">
                                        <button type="button" class="btn btn-secondary btn-sm" onClick={() => setEditingSale(s)}>Ubah</button>
                                        {s.status === 'minta-batal' && (
                                          <button type="button" class="btn btn-secondary btn-sm" onClick={async () => {
                                            await api(`/sales/${s._id}/void`, { tolak: true });
                                            showToast('Pembatalan ditolak');
                                            loadTx(txPage);
                                          }}>Tolak batal</button>
                                        )}
                                        <button type="button" class="btn btn-secondary btn-sm text-error" onClick={() => setConfirmVoid(s)}>Batalkan</button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : tx && txTab === 'expenses' ? (
                <>
                  {txSummary && (
                    <>
                      <div class="kpi-grid-2">
                        <div class="kpi-card">
                          <span class="kpi-label">Jumlah Transaksi Keluar</span>
                          <span class="kpi-val">{txSummary.expensesSummary.count.toLocaleString('id-ID')}</span>
                        </div>
                        <div class="kpi-card">
                          <span class="kpi-label">Total Pengeluaran</span>
                          <span class="kpi-val text-error">{rp(txSummary.expensesSummary.total)}</span>
                        </div>
                      </div>

                      {txSummary.expensesSummary.byCategory.length > 0 && (
                        <div class="detail-grid">
                          <div class="section-block">
                            <div class="section-head">
                              <h2 class="t-title">Ringkasan per Kategori</h2>
                              <span class="t-body-sm muted">Ketuk baris untuk filter</span>
                            </div>
                            <div class="table-wrap">
                              <table class="table">
                                <thead>
                                  <tr>
                                    <th>Kategori</th>
                                    <th class="text-right">Frekuensi</th>
                                    <th class="text-right">Total</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {txSummary.expensesSummary.byCategory.map(c => (
                                    <tr
                                      key={c.kategori}
                                      class={`table-row-click ${txKategori === c.kategori ? 'active-row' : ''}`}
                                      onClick={() => setTxKategori(txKategori === c.kategori ? '' : c.kategori)}
                                    >
                                      <td><span class="badge badge-neutral">{KATEGORI_LABELS[c.kategori] || c.kategori}</span></td>
                                      <td class="text-right font-mono">{c.count}×</td>
                                      <td class="text-right font-mono fw-700 text-error">{rp(c.total)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                                <tfoot>
                                  <tr>
                                    <td>Total</td>
                                    <td class="text-right font-mono">{txSummary.expensesSummary.count}×</td>
                                    <td class="text-right font-mono text-error">{rp(txSummary.expensesSummary.total)}</td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          </div>

                          <div class="section-block">
                            <div class="section-head">
                              <h2 class="t-title">Detail per Item Keluar</h2>
                              <span class="t-body-sm muted">{txSummary.expensesSummary.byItem.length} item</span>
                            </div>
                            <div class="table-wrap">
                              <table class="table">
                                <thead>
                                  <tr>
                                    <th>Keterangan</th>
                                    <th>Kategori</th>
                                    <th class="text-right">Freq</th>
                                    <th class="text-right">Total</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {txSummary.expensesSummary.byItem.map(it => (
                                    <tr key={it.kategori + '|' + it.keterangan}>
                                      <td class="fw-600">{it.keterangan}</td>
                                      <td><span class="badge badge-neutral">{KATEGORI_LABELS[it.kategori] || it.kategori}</span></td>
                                      <td class="text-right font-mono">{it.count}×</td>
                                      <td class="text-right font-mono fw-700">{rp(it.total)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div class="section-block">
                    <div class="section-head">
                      <h2 class="t-title">Daftar Pengeluaran</h2>
                      <span class="t-body-sm muted">
                        {tx.x.length} data ditampilkan{txSummary ? ` dari ${txSummary.expensesSummary.count}` : ''}
                      </span>
                    </div>
                    {!tx.x.length ? (
                      <div class="empty-state">
                        <Icon name="receipt" size={32} className="muted" />
                        <h3 class="t-title">Belum ada pengeluaran</h3>
                        <p class="t-body-sm muted">Tidak ada catatan pengeluaran sesuai filter yang dipilih.</p>
                      </div>
                    ) : (
                      <div class="table-wrap">
                        <table class="table">
                          <thead>
                            <tr>
                              <th>Waktu</th>
                              <th>Cabang</th>
                              <th>Kategori</th>
                              <th>Keterangan</th>
                              <th class="text-right">Jumlah</th>
                            </tr>
                          </thead>
                          <tbody>
                            {tx.x.map(x => (
                              <tr key={x._id}>
                                <td class="t-mono-sm">{wibDateTime(x.at)}</td>
                                <td class="fw-600">{branchMap[x.branchId] || '-'}</td>
                                <td><span class="badge badge-neutral">{KATEGORI_LABELS[x.kategori] || x.kategori}</span></td>
                                <td>{x.keterangan}</td>
                                <td class="text-right font-mono fw-700 text-error">-{rp(x.jumlah)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}

              {tx && (
                <div class="pager">
                  <button type="button" class="btn btn-secondary btn-sm" disabled={txPage < 2 || txState === 'loading'} onClick={() => loadTx(txPage - 1)}>Sebelumnya</button>
                  <span class="t-mono-sm muted">Halaman {txPage}</span>
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    disabled={txState === 'loading' || (txTab === 'sales' ? tx.s.length < 50 : tx.x.length < 50)}
                    onClick={() => loadTx(txPage + 1)}
                  >Berikutnya</button>
                </div>
              )}
            </section>
          )}

          {/* === SECTION: KELOLA & MODAL (matches z1/screen.png) === */}
          {section === 'kelola' && (
            masterState === 'loading' && !data.branches.length ? (
              <div style="display:flex;flex-direction:column;gap:20px;">
                <div class="skeleton" style="height:220px;" />
                <div class="skeleton" style="height:260px;" />
              </div>
            ) : masterState === 'error' ? (
              <div class="banner-error" style="max-width:560px;">
                <div class="row-gap">
                  <Icon name="alert" size={20} />
                  <h2 class="t-title">Gagal memuat data cabang &amp; akun</h2>
                </div>
                <p class="t-body">{masterErr}</p>
                <button type="button" class="btn btn-danger" style="align-self:flex-start;" onClick={loadMaster}>Coba lagi</button>
              </div>
            ) : (
              <>
                {/* 1. Daftar Cabang */}
                <section class="section-block" aria-label="Daftar cabang">
                  <div class="section-head">
                    <h2 class="t-h2">Daftar Cabang</h2>
                    <span class="t-body-sm muted">{filteredBranches.length} cabang ditampilkan</span>
                  </div>
                  {!filteredBranches.length ? (
                    <div class="empty-state">
                      <Icon name="store" size={32} className="muted" />
                      <h3 class="t-title">Belum ada cabang</h3>
                      <p class="t-body-sm muted">Tambahkan cabang pertama agar kasir bisa mulai bertugas.</p>
                      <button type="button" class="btn btn-primary" onClick={() => openModal('branches')}>Tambah cabang pertama</button>
                    </div>
                  ) : (
                    <div class="table-wrap">
                      <table class="table">
                        <thead>
                          <tr>
                            <th>Nama Cabang</th>
                            <th>Alamat</th>
                            <th class="text-right">Potongan Grab</th>
                            <th>Status</th>
                            <th class="text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredBranches.map(b => (
                            <tr key={b._id}>
                              <td class="fw-600">{b.nama}</td>
                              <td class="muted">{b.alamat || '-'}</td>
                              <td class="text-right font-mono fw-700">{b.grabPct ?? me?.defaultGrabPct ?? 0}%</td>
                              <td>
                                <span class={`badge ${b.aktif ? 'badge-success' : 'badge-offline'}`}>
                                  {b.aktif ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td class="text-right">
                                <div class="row-actions">
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => openModal('branches', b)}>Edit</button>
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => toggleItem('branches', b)}>
                                    {b.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* 2. Akun Karyawan */}
                <section class="section-block" aria-label="Daftar akun karyawan">
                  <div class="section-head">
                    <h2 class="t-h2">Akun Karyawan</h2>
                    <span class="t-body-sm muted">{filteredUsers.length} akun karyawan</span>
                  </div>
                  {!filteredUsers.length ? (
                    <div class="empty-state">
                      <Icon name="addUser" size={32} className="muted" />
                      <h3 class="t-title">Belum ada akun karyawan</h3>
                      <p class="t-body-sm muted">Buat akun login untuk kasir di cabang yang sudah aktif.</p>
                      <button type="button" class="btn btn-primary" disabled={!data.branches.length} onClick={() => openModal('users')}>Tambah akun</button>
                    </div>
                  ) : (
                    <div class="table-wrap">
                      <table class="table">
                        <thead>
                          <tr>
                            <th>Nama Karyawan</th>
                            <th>Username</th>
                            <th>Cabang</th>
                            <th>Status</th>
                            <th class="text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsers.map(u => (
                            <tr key={u._id}>
                              <td class="fw-600">{u.nama}</td>
                              <td class="t-mono-sm muted">{u.username}</td>
                              <td>{branchMap[u.branchId] || '-'}</td>
                              <td>
                                <span class={`badge ${u.aktif ? 'badge-success' : 'badge-offline'}`}>
                                  {u.aktif ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td class="text-right">
                                <div class="row-actions">
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => openModal('reset', u)}>Reset sandi</button>
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => openModal('users', u)}>Edit</button>
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => toggleItem('users', u)}>
                                    {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* 3. Platform Delivery & Potongan */}
                <section class="section-block" aria-label="Platform delivery">
                  <div class="section-head">
                    <h2 class="t-h2">Platform Delivery &amp; Potongan</h2>
                    <span class="t-body-sm muted">{filteredPlatforms.length} platform terdaftar</span>
                  </div>
                  {!filteredPlatforms.length ? (
                    <div class="empty-state">
                      <Icon name="bike" size={32} className="muted" />
                      <h3 class="t-title">Belum ada platform delivery</h3>
                      <p class="t-body-sm muted">Tambahkan GrabFood, ShopeeFood, GoFood, atau platform lain beserta potongan komisinya.</p>
                      <button type="button" class="btn btn-primary" onClick={() => openModal('platforms')}>Tambah platform</button>
                    </div>
                  ) : (
                    <div class="table-wrap">
                      <table class="table">
                        <thead>
                          <tr>
                            <th>Platform</th>
                            <th>Cakupan Cabang</th>
                            <th class="text-right">Potongan Komisi</th>
                            <th>Status di Kasir</th>
                            <th class="text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPlatforms.map(p => (
                            <tr key={p._id}>
                              <td class="fw-600">{p.nama}</td>
                              <td class="muted">{p.branchId ? (branchMap[p.branchId] || '-') : 'Semua Cabang'}</td>
                              <td class="text-right font-mono fw-700">{p.pct}%</td>
                              <td>
                                <span class={`badge ${p.aktif ? 'badge-success' : 'badge-offline'}`}>
                                  {p.aktif ? 'Tampil di Kasir' : 'Disembunyikan'}
                                </span>
                              </td>
                              <td class="text-right">
                                <div class="row-actions">
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => openModal('platforms', p)}>Edit</button>
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => toggleItem('platforms', p)}>
                                    {p.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* 4. Daftar Produk */}
                <section class="section-block" aria-label="Daftar produk">
                  <div class="section-head">
                    <h2 class="t-h2">Daftar Produk</h2>
                    <span class="t-body-sm muted">{data.products.length} produk terdaftar</span>
                  </div>
                  {!data.products.length ? (
                    <div class="empty-state">
                      <Icon name="donut" size={32} className="muted" />
                      <h3 class="t-title">Belum ada produk</h3>
                      <p class="t-body-sm muted">Tambahkan varian donat atau paket agar muncul di layar kasir.</p>
                      <button type="button" class="btn btn-primary" onClick={() => openModal('products')}>Tambah produk</button>
                    </div>
                  ) : (
                    <div class="table-wrap">
                      <table class="table">
                        <thead>
                          <tr>
                            <th>Nama Produk</th>
                            <th class="text-right">Harga Jual</th>
                            <th>Status di Kasir</th>
                            <th class="text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.products.map(p => (
                            <tr key={p._id}>
                              <td class="fw-600">{p.nama}</td>
                              <td class="text-right font-mono fw-700">{rp(p.harga)}</td>
                              <td>
                                <span class={`badge ${p.aktif ? 'badge-success' : 'badge-offline'}`}>
                                  {p.aktif ? 'Tampil di Kasir' : 'Disembunyikan'}
                                </span>
                              </td>
                              <td class="text-right">
                                <div class="row-actions">
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => openModal('products', p)}>Edit</button>
                                  <button type="button" class="btn btn-secondary btn-sm" onClick={() => toggleItem('products', p)}>
                                    {p.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )
          )}
        </main>
      </div>

      {/* === MODALS === */}
      {modal?.type === 'branches' && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-branch-title" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 id="modal-branch-title" class="t-h2">{modal.item ? 'Edit Cabang' : 'Tambah Cabang Baru'}</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={closeModal}><Icon name="close" size={20} /></button>
            </div>
            <form class="form-stack" onSubmit={e => submitMaster(e, 'branches')}>
              <div class="field">
                <label for="m-br-name">Nama cabang</label>
                <input id="m-br-name" class="input" name="nama" defaultValue={modal.item?.nama || ''} placeholder="Contoh: Cabang Bintaro" required />
              </div>
              <div class="field">
                <label for="m-br-addr">Alamat singkat</label>
                <input id="m-br-addr" class="input" name="alamat" defaultValue={modal.item?.alamat || ''} placeholder="Jl. Kesehatan Raya No. 12" />
              </div>
              <div class="field">
                <label for="m-br-grab">Potongan Grab (%)</label>
                <input id="m-br-grab" class="input input-mono" name="grabPct" type="number" min="0" max="100" step="0.1" defaultValue={modal.item?.grabPct ?? me?.defaultGrabPct ?? 0} />
              </div>
              {formErr && <div class="banner-error"><span class="t-body-sm">{formErr}</span></div>}
              <div class="modal-foot">
                <button type="button" class="btn btn-secondary" onClick={closeModal}>Batal</button>
                <button type="submit" class="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan cabang'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.type === 'platforms' && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-platform-title" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 id="modal-platform-title" class="t-h2">{modal.item ? 'Edit Platform Delivery' : 'Tambah Platform Delivery'}</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={closeModal}><Icon name="close" size={20} /></button>
            </div>
            <form class="form-stack" onSubmit={e => submitMaster(e, 'platforms')}>
              <div class="field">
                <label for="m-pf-name">Nama platform</label>
                <input id="m-pf-name" class="input" name="nama" defaultValue={modal.item?.nama || ''} placeholder="Contoh: GrabFood, ShopeeFood, GoFood" required />
              </div>
              <div class="field">
                <label for="m-pf-pct">Potongan komisi (%)</label>
                <input id="m-pf-pct" class="input input-mono" name="pct" type="number" min="0" max="100" step="0.1" defaultValue={modal.item?.pct ?? 20} required />
              </div>
              <div class="field">
                <label for="m-pf-branch">Berlaku di cabang</label>
                <select id="m-pf-branch" class="select" name="branchId" defaultValue={modal.item?.branchId || 'all'}>
                  <option value="all">Semua Cabang</option>
                  {data.branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                </select>
              </div>
              {formErr && <div class="banner-error"><span class="t-body-sm">{formErr}</span></div>}
              <div class="modal-foot">
                <button type="button" class="btn btn-secondary" onClick={closeModal}>Batal</button>
                <button type="submit" class="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan platform'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.type === 'reset' && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-reset-title" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 id="modal-reset-title" class="t-h2">Reset Password</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={closeModal}><Icon name="close" size={20} /></button>
            </div>
            <p class="t-body-sm muted">
              Atur password baru untuk <b>{modal.item.nama}</b> (<span class="font-mono">{modal.item.username}</span>).
            </p>
            <form class="form-stack" onSubmit={submitResetPassword}>
              <div class="field">
                <label for="m-rs-pass">Password baru</label>
                <input id="m-rs-pass" class="input" name="password" type="password" minlength="6" placeholder="Minimal 6 karakter" required />
              </div>
              {formErr && <div class="banner-error"><span class="t-body-sm">{formErr}</span></div>}
              <div class="modal-foot">
                <button type="button" class="btn btn-secondary" onClick={closeModal}>Batal</button>
                <button type="submit" class="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan password'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.type === 'products' && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-prod-title" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 id="modal-prod-title" class="t-h2">{modal.item ? 'Edit Produk' : 'Tambah Produk Baru'}</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={closeModal}><Icon name="close" size={20} /></button>
            </div>
            <form class="form-stack" onSubmit={e => submitMaster(e, 'products')}>
              <div class="field">
                <label for="m-pr-name">Nama produk</label>
                <input id="m-pr-name" class="input" name="nama" defaultValue={modal.item?.nama || ''} placeholder="Contoh: Donat Gula Halus" required />
              </div>
              <div class="field">
                <label for="m-pr-price">Harga jual (Rp)</label>
                <input id="m-pr-price" class="input input-mono" name="harga" type="number" min="0" inputmode="numeric" defaultValue={modal.item?.harga ?? ''} placeholder="3500" required />
              </div>
              {formErr && <div class="banner-error"><span class="t-body-sm">{formErr}</span></div>}
              <div class="modal-foot">
                <button type="button" class="btn btn-secondary" onClick={closeModal}>Batal</button>
                <button type="submit" class="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan produk'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.type === 'users' && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-user-title" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 id="modal-user-title" class="t-h2">{modal.item ? 'Edit Akun Karyawan' : 'Tambah Akun Karyawan'}</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={closeModal}><Icon name="close" size={20} /></button>
            </div>
            <form class="form-stack" onSubmit={e => submitMaster(e, 'users')}>
              <div class="field">
                <label for="m-us-name">Nama lengkap</label>
                <input id="m-us-name" class="input" name="nama" defaultValue={modal.item?.nama || ''} placeholder="Contoh: Siti Aminah" required />
              </div>
              <div class="field">
                <label for="m-us-user">Username login</label>
                <input id="m-us-user" class="input input-mono" name="username" autocapitalize="none" defaultValue={modal.item?.username || ''} placeholder="siti_tebet" required />
              </div>
              <div class="field">
                <label for="m-us-pass">{modal.item ? 'Password baru (kosongkan jika tidak diubah)' : 'Password awal'}</label>
                <input id="m-us-pass" class="input" name="password" type="password" placeholder="Minimal 6 karakter" required={!modal.item} />
              </div>
              <div class="field">
                <label for="m-us-branch">Cabang penugasan</label>
                <select id="m-us-branch" class="select" name="branchId" defaultValue={modal.item?.branchId || data.branches[0]?._id || ''} required>
                  {data.branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                </select>
              </div>
              {formErr && <div class="banner-error"><span class="t-body-sm">{formErr}</span></div>}
              <div class="modal-foot">
                <button type="button" class="btn btn-secondary" onClick={closeModal}>Batal</button>
                <button type="submit" class="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan akun'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal?.type === 'capital' && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-cap-title" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 id="modal-cap-title" class="t-h2">Catat Setoran Modal</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={closeModal}><Icon name="close" size={20} /></button>
            </div>
            <form class="form-stack" onSubmit={e => submitMaster(e, 'capital')}>
              <div class="field">
                <label for="m-cp-branch">Cabang tujuan</label>
                <select id="m-cp-branch" class="select" name="branchId" defaultValue={data.branches[0]?._id || ''} required>
                  {data.branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                </select>
              </div>
              <div class="field">
                <label for="m-cp-jml">Jumlah modal (Rp)</label>
                <input id="m-cp-jml" class="input input-mono" name="jumlah" type="number" min="0" inputmode="numeric" placeholder="500000" required />
              </div>
              <div class="field">
                <label for="m-cp-ket">Keterangan</label>
                <input id="m-cp-ket" class="input" name="keterangan" placeholder="Contoh: Tambahan modal belanja awal" />
              </div>
              {formErr && <div class="banner-error"><span class="t-body-sm">{formErr}</span></div>}
              <div class="modal-foot">
                <button type="button" class="btn btn-secondary" onClick={closeModal}>Batal</button>
                <button type="submit" class="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan setoran'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmVoid && (
        <div class="modal-backdrop" role="dialog" aria-modal="true" onClick={e => e.target === e.currentTarget && setConfirmVoid(null)}>
          <div class="modal-card">
            <div class="modal-head">
              <h2 class="t-h2">Batalkan transaksi?</h2>
              <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={() => setConfirmVoid(null)}><Icon name="close" size={20} /></button>
            </div>
            <p class="t-body muted">Transaksi senilai {rp(confirmVoid.total)} akan ditandai batal dan tidak dihitung dalam omzet.</p>
            <div class="modal-foot">
              <button type="button" class="btn btn-secondary" onClick={() => setConfirmVoid(null)}>Batal</button>
              <button type="button" class="btn btn-danger" onClick={async () => {
                await api(`/sales/${confirmVoid._id}/void`, {});
                setConfirmVoid(null);
                showToast('Transaksi dibatalkan');
                loadTx(txPage);
                loadReport();
              }}>Ya, batalkan</button>
            </div>
          </div>
        </div>
      )}

      {editingSale && (
        <EditSaleModal
          sale={editingSale}
          platforms={data.platforms}
          onClose={() => setEditingSale(null)}
          onSaved={() => {
            setEditingSale(null);
            showToast('Penjualan diperbarui');
            loadTx(txPage);
            loadReport();
          }}
        />
      )}
    </div>
  );
}
