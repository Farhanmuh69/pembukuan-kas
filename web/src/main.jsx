import { render } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { useState, useEffect, useRef } from 'preact/hooks';
import { api, store, rp, newId, wibClock, wibDateTime } from './lib';
import { Icon } from './Icons';
import { EditSaleModal } from './EditSaleModal';
import './style.css';

const Owner = lazy(() => import('./Owner'));
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const values = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

const METODE_LABELS = { cash: 'Cash', qris: 'QRIS', grab: 'Grab' };
const STATUS_INFO = {
  ok: { label: 'Selesai', cls: 'badge-success' },
  'minta-batal': { label: 'Minta batal', cls: 'badge-warning' },
  batal: { label: 'Batal', cls: 'badge-offline' }
};
const KATEGORI_LABELS = {
  bahan: 'Belanja bahan',
  operasional: 'Operasional',
  gaji: 'Gaji',
  tabungan: 'Tabungan'
};

function ConfirmModal({ title, body, confirmLabel = 'Ya, lanjutkan', danger = false, onCancel, onConfirm }) {
  return (
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div class="modal-card">
        <div class="modal-head">
          <h2 id="confirm-title" class="t-h2">{title}</h2>
          <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={onCancel}>
            <Icon name="close" size={20} />
          </button>
        </div>
        <p class="t-body muted">{body}</p>
        <div class="modal-foot">
          <button type="button" class="btn btn-secondary" onClick={onCancel}>Batal</button>
          <button type="button" class={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [me, setMe] = useState(() => read('me'));
  const [msg, setMsg] = useState('');
  const [q, setQ] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [dash, setDash] = useState(() => read('me')?.role === 'owner');
  const [loginBusy, setLoginBusy] = useState(false);
  const [toast, setToast] = useState('');
  const busy = useRef(false);
  const toastTimer = useRef(null);

  const showToast = text => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  };

  const mine = async () => {
    const u = read('me');
    return (await store('getAll')).filter(x => x.uid === u?.id);
  };
  const refresh = async () => {
    setOnline(navigator.onLine);
    setQ(await mine());
  };
  const logged = u => { save('me', u); setMe(u); };

  async function sync() {
    if (busy.current || !read('me')) return;
    busy.current = true;
    try {
      for (const x of await mine()) {
        try {
          await api(x.path, x.body);
          await store('delete', x.no);
        } catch (e) {
          if (e.status === 401) { setMe(null); break; }
          if (!e.status || e.status >= 500 || e.status === 429) break;
          await store('put', { ...x, error: e.message });
        }
      }
    } finally {
      busy.current = false;
      refresh();
    }
  }

  async function send(path, body) {
    await store('add', { uid: me.id, path, body: { at: new Date().toISOString(), ...body } });
    setMsg('');
    await refresh();
    sync();
  }

  useEffect(() => {
    api('/auth/me').then(u => {
      logged(u);
      sync();
    }).catch(e => {
      if (e.status === 401) { localStorage.removeItem('me'); setMe(null); }
    });
    refresh();
    const onOnline = () => { setOnline(true); sync(); };
    const onOffline = () => { setOnline(false); refresh(); };
    addEventListener('online', onOnline);
    addEventListener('offline', onOffline);
    const t = setInterval(sync, 20000);
    return () => {
      clearInterval(t);
      removeEventListener('online', onOnline);
      removeEventListener('offline', onOffline);
    };
  }, []);

  const bad = q.find(x => x.error);
  const syncBadge = bad
    ? { label: `Gagal (${q.length})`, icon: 'alert', cls: 'badge-error', detail: bad.error }
    : q.length
      ? { label: `Tersimpan di HP (${q.length})`, icon: 'smartphone', cls: 'badge-warning', detail: '' }
      : online
        ? { label: 'Terkirim', icon: 'cloudDone', cls: 'badge-success', detail: '' }
        : { label: 'Offline', icon: 'cloudOff', cls: 'badge-offline', detail: '' };

  async function logout() {
    if ((await mine()).length) {
      showToast('Masih ada data belum terkirim di HP');
      return;
    }
    try {
      await api('/auth/logout', {});
      localStorage.removeItem('me');
      setMe(null);
      setDash(false);
    } catch {
      showToast('Logout butuh koneksi internet');
    }
  }

  async function onLogin(e) {
    const d = values(e);
    setLoginBusy(true); setMsg('');
    try {
      const u = await api('/auth/login', d);
      logged(u);
      setDash(u.role === 'owner');
      sync();
    } catch (x) {
      setMsg(x.message);
    } finally {
      setLoginBusy(false);
    }
  }

  if (!me) {
    return (
      <div class="login-shell">
        <div class="login-card">
          <div class="login-brand">
            <div class="login-logo">
              <Icon name="donut" size={28} className="text-primary" />
            </div>
            <h1 class="t-brand-lg">Donat 57</h1>
            <p class="t-body-sm muted">Masuk ke kasir atau panel owner</p>
          </div>

          {!online && (
            <div class="banner-offline">
              <div class="row-gap">
                <Icon name="cloudOff" size={18} />
                <span class="t-body-sm">Sedang offline. Login butuh koneksi internet.</span>
              </div>
            </div>
          )}

          {msg && (
            <div class="banner-error" role="alert">
              <div class="row-gap">
                <Icon name="alert" size={18} />
                <span class="t-body-sm fw-600">{msg}</span>
              </div>
            </div>
          )}

          <form class="form-stack" onSubmit={onLogin}>
            <div class="field">
              <label for="login-username">Username</label>
              <input id="login-username" class="input" name="username" placeholder="Contoh: rina_tebet" autocapitalize="none" autocomplete="username" required />
            </div>
            <div class="field">
              <label for="login-password">Password</label>
              <input id="login-password" class="input" name="password" type="password" placeholder="Masukkan password" autocomplete="current-password" required />
            </div>
            <button type="submit" class="btn btn-primary btn-lg btn-full" disabled={loginBusy} style="margin-top:4px;">
              {loginBusy ? 'Memproses…' : 'Masuk'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (dash && me.role === 'owner') {
    return (
      <>
        <Suspense fallback={<div class="login-shell"><p class="t-body muted">Memuat panel owner…</p></div>}>
          <Owner
            me={me}
            syncBadge={syncBadge}
            online={online}
            onSync={sync}
            onKasir={() => setDash(false)}
            onLogout={logout}
            showToast={showToast}
          />
        </Suspense>
        {toast && <div class="toast toast-corner" role="status">{toast}</div>}
      </>
    );
  }

  return (
    <>
      <Kasir
        key={me.id}
        me={me}
        send={send}
        sync={sync}
        syncBadge={syncBadge}
        online={online}
        msg={msg}
        setMsg={setMsg}
        onOwner={() => setDash(true)}
        onLogout={logout}
        showToast={showToast}
      />
      {toast && <div class="toast toast-top" role="status">{toast}</div>}
    </>
  );
}

function Kasir({ me, send, sync, syncBadge, online, msg, setMsg, onOwner, onLogout, showToast }) {
  const owner = me.role === 'owner';
  const [tab, setTab] = useState('kasir');
  const [products, setProducts] = useState(() => read('products') || []);
  const [prodState, setProdState] = useState(() => (read('products') || []).length ? 'ok' : 'loading');
  const [platforms, setPlatforms] = useState(() => read('platforms') || []);
  const [branches, setBranches] = useState(() => read('branches') || []);
  const [branchId, setBranch] = useState('');
  const [shift, setShift] = useState(() => read('shift:' + me.id));
  const [cart, setCart] = useState({});
  const [qtyDraft, setQtyDraft] = useState({});
  const [metode, setMetode] = useState('cash');
  const [platformId, setPlatformId] = useState('');
  const [showPlatforms, setShowPlatforms] = useState(false);
  const [hist, setHist] = useState(null);
  const [histTab, setHistTab] = useState('sales');
  const [histLoading, setHistLoading] = useState(false);
  const [histErr, setHistErr] = useState('');
  const [page, setPage] = useState(1);
  const [clock, setClock] = useState(wibClock);
  const [confirmClose, setConfirmClose] = useState(null);
  const [confirmVoid, setConfirmVoid] = useState(null);
  const [editingSale, setEditingSale] = useState(null);

  const loadProducts = async () => {
    setProdState(prev => products.length ? prev : 'loading');
    try {
      const p = await api('/products');
      const a = p.filter(x => x.aktif);
      setProducts(a);
      save('products', a);
      setProdState('ok');
    } catch {
      setProdState(products.length ? 'ok' : 'error');
    }
  };

  useEffect(() => {
    loadProducts();
    api('/platforms').then(p => {
      const a = p.filter(x => x.aktif);
      setPlatforms(a);
      save('platforms', a);
    }).catch(() => {});
    if (owner) {
      api('/branches').then(b => {
        const a = b.filter(x => x.aktif);
        setBranches(a);
        save('branches', a);
      }).catch(() => {});
    }
    const t = setInterval(() => setClock(wibClock()), 15000);
    return () => clearInterval(t);
  }, []);

  const loadHist = async p => {
    setHistLoading(true); setHistErr(''); setMsg('');
    try {
      const [s, x] = await Promise.all([api('/sales?page=' + p), api('/expenses?page=' + p)]);
      setHist({ s, x });
      setPage(p);
    } catch (e) {
      setHistErr(e.message === 'Failed to fetch' ? 'Riwayat butuh koneksi internet.' : e.message);
    } finally {
      setHistLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'riwayat' && !hist && !histLoading) loadHist(1);
  }, [tab]);

  const activeBranchId = shift?.branchId || branchId || branches[0]?._id || me.branchId;
  const cab = owner ? { branchId: activeBranchId } : {};
  const activeBranchName = owner
    ? (branches.find(b => b._id === activeBranchId)?.nama || 'Pilih cabang')
    : (me.branchNama || me.nama);
  const branchPlatforms = platforms.filter(p => !p.branchId || String(p.branchId) === String(activeBranchId));
  const selectedPlatform = branchPlatforms.find(p => p._id === platformId) || null;

  const items = Object.values(cart);
  const totalQty = items.reduce((a, i) => a + i.qty, 0);
  const total = items.reduce((a, i) => a + i.qty * i.harga, 0);

  const add = (p, n) => {
    setQtyDraft(d => {
      if (!(p._id in d)) return d;
      const x = { ...d };
      delete x[p._id];
      return x;
    });
    setCart(c => {
      const qty = Math.min(10000, (c[p._id]?.qty || 0) + n);
      const x = { ...c, [p._id]: { productId: p._id, harga: p.harga, nama: p.nama, qty } };
      if (qty < 1) delete x[p._id];
      return x;
    });
  };

  const setQtyInput = (item, raw) => {
    const clean = raw.replace(/\D/g, '');
    setQtyDraft(d => ({ ...d, [item.productId]: clean }));
    if (clean === '') return;
    const n = parseInt(clean, 10);
    if (n >= 1) {
      const qty = Math.min(10000, n);
      setCart(c => c[item.productId] ? { ...c, [item.productId]: { ...c[item.productId], qty } } : c);
      if (n > 10000) setQtyDraft(d => ({ ...d, [item.productId]: '10000' }));
    }
  };

  const commitQtyInput = productId => {
    const raw = qtyDraft[productId];
    setQtyDraft(d => {
      if (!(productId in d)) return d;
      const x = { ...d };
      delete x[productId];
      return x;
    });
    if (raw !== undefined && raw !== '' && parseInt(raw, 10) === 0) {
      setCart(c => {
        if (!c[productId]) return c;
        const x = { ...c };
        delete x[productId];
        return x;
      });
    }
  };

  const pay = async () => {
    if (!items.length || !shift) return;
    const data = items;
    const m = metode;
    const pf = m === 'grab' ? selectedPlatform : null;
    setCart({});
    setQtyDraft({});
    setShowPlatforms(false);
    await send('/sales', { ...cab, clientId: newId(), shiftId: shift.id, metode: m, ...(pf ? { platformId: pf._id } : {}), items: data });
    showToast(`Penjualan ${pf ? pf.nama : METODE_LABELS[m]} tersimpan`);
  };

  const handleOpenShift = async e => {
    const d = values(e);
    const id = newId();
    await send('/shifts/open', { ...cab, ...d, clientId: id });
    const s = { id, ...cab, openedAt: new Date().toISOString() };
    save('shift:' + me.id, s);
    setShift(s);
    setTab('kasir');
    showToast('Shift berhasil dibuka');
  };

  const handleCloseShiftSubmit = async () => {
    const d = confirmClose;
    setConfirmClose(null);
    await send('/shifts/close', { ...d, clientId: shift.id });
    localStorage.removeItem('shift:' + me.id);
    setShift(null);
    showToast('Shift berhasil ditutup');
  };

  const handleExpense = async e => {
    const d = values(e);
    e.target.reset();
    await send('/expenses', { ...cab, ...d, clientId: newId(), shiftId: shift.id });
    showToast('Pengeluaran tersimpan');
  };

  const headerSub = `${activeBranchName} • ${shift ? 'Shift aktif' : 'Shift belum dibuka'}`;

  return (
    <div class="pos-shell">
      {/* Header */}
      <header class="pos-header">
        <div class="pos-header-title">
          <span class="t-brand">Donat 57</span>
          <span class="pos-header-sub">{headerSub}</span>
        </div>
        <button type="button" class={`badge ${syncBadge.cls}`} onClick={() => { sync(); if (syncBadge.detail) showToast(syncBadge.detail); }} title="Ketuk untuk sinkronisasi">
          <Icon name={syncBadge.icon} size={14} />
          <span>{syncBadge.label}</span>
        </button>
      </header>

      {/* Main Content */}
      <main class="pos-main">
        {!online && (
          <div class="banner-offline">
            <div class="row-gap">
              <Icon name="cloudOff" size={18} />
              <span class="t-body-sm">Mode offline aktif. Penjualan disimpan di HP.</span>
            </div>
          </div>
        )}

        {(syncBadge.detail || msg) && (
          <div class="banner-error">
            <div class="row-gap">
              <Icon name="alert" size={18} />
              <span class="t-body-sm">{msg || syncBadge.detail}</span>
            </div>
            {syncBadge.detail && (
              <button type="button" class="btn btn-danger btn-sm" style="align-self:flex-start;" onClick={sync}>Kirim ulang sekarang</button>
            )}
          </div>
        )}

        {/* TAB: KASIR */}
        {tab === 'kasir' && (
          !shift ? (
            <div class="empty-state">
              <Icon name="clock" size={32} className="muted" />
              <h1 class="t-title">Shift belum dibuka</h1>
              <p class="t-body-sm muted">Buka shift terlebih dahulu untuk mulai mencatat penjualan.</p>
              <button type="button" class="btn btn-primary" onClick={() => setTab('shift')}>Buka shift sekarang</button>
            </div>
          ) : (
            <section aria-label="Daftar produk donat" style="display:flex;flex-direction:column;gap:10px;">
              <div class="pos-section-head">
                <h1 class="t-title">Pilih Produk</h1>
                <span class="t-mono-sm muted">{clock}</span>
              </div>

              {prodState === 'loading' ? (
                <div class="product-grid">
                  {[1, 2, 3, 4].map(i => <div key={i} class="skeleton" style="min-height:92px;" />)}
                </div>
              ) : prodState === 'error' ? (
                <div class="banner-error">
                  <span class="t-body-sm">Gagal memuat daftar produk dari server.</span>
                  <button type="button" class="btn btn-danger btn-sm" style="align-self:flex-start;" onClick={loadProducts}>Muat ulang menu</button>
                </div>
              ) : !products.length ? (
                <div class="empty-state">
                  <Icon name="donut" size={32} className="muted" />
                  <h2 class="t-title">Belum ada produk aktif</h2>
                  <p class="t-body-sm muted">Hubungi owner untuk menambahkan produk, atau muat ulang menu.</p>
                  <button type="button" class="btn btn-primary" onClick={loadProducts}>Muat ulang menu</button>
                </div>
              ) : (
                <div class="product-grid">
                  {products.map(p => {
                    const inQty = cart[p._id]?.qty || 0;
                    return (
                      <button
                        key={p._id}
                        type="button"
                        class={`product-card ${inQty > 0 ? 'in-cart' : ''}`}
                        onClick={() => add(p, 1)}
                      >
                        {inQty > 0 && <span class="product-qty-badge">{inQty}</span>}
                        <span class="product-name">{p.nama}</span>
                        <span class="product-price">{rp(p.harga)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )
        )}

        {/* TAB: BIAYA */}
        {tab === 'biaya' && (
          !shift ? (
            <div class="empty-state">
              <Icon name="clock" size={32} className="muted" />
              <h1 class="t-title">Shift belum dibuka</h1>
              <p class="t-body-sm muted">Buka shift terlebih dahulu sebelum mencatat pengeluaran.</p>
              <button type="button" class="btn btn-primary" onClick={() => setTab('shift')}>Buka shift sekarang</button>
            </div>
          ) : (
            <section class="card" aria-label="Catat pengeluaran" style="display:flex;flex-direction:column;gap:14px;">
              <div>
                <h1 class="t-h2">Catat Pengeluaran</h1>
                <p class="t-body-sm muted">Pengeluaran otomatis masuk hitungan kas shift ini.</p>
              </div>
              <form class="form-stack" onSubmit={handleExpense}>
                <div class="field">
                  <label for="exp-kat">Kategori</label>
                  <select id="exp-kat" class="select" name="kategori">
                    <option value="bahan">Belanja bahan</option>
                    <option value="operasional">Operasional</option>
                    <option value="gaji">Gaji</option>
                    <option value="tabungan">Tabungan</option>
                  </select>
                </div>
                <div class="field">
                  <label for="exp-ket">Keterangan</label>
                  <input id="exp-ket" class="input" name="keterangan" placeholder="Contoh: Beli minyak goreng 2L" required />
                </div>
                <div class="field">
                  <label for="exp-jml">Jumlah (Rp)</label>
                  <input id="exp-jml" class="input input-mono" name="jumlah" type="number" min="0" inputmode="numeric" placeholder="0" required />
                </div>
                <button type="submit" class="btn btn-primary btn-lg btn-full" style="margin-top:4px;">Simpan pengeluaran</button>
              </form>
            </section>
          )
        )}

        {/* TAB: RIWAYAT */}
        {tab === 'riwayat' && (
          <section aria-label="Riwayat transaksi" style="display:flex;flex-direction:column;gap:12px;">
            <div class="row-between">
              <h1 class="t-h2">{owner ? 'Semua Transaksi' : 'Riwayat Hari Ini'}</h1>
              <button type="button" class="btn btn-secondary btn-sm" onClick={() => loadHist(page)} disabled={histLoading}>
                <Icon name="refresh" size={14} />
                <span>Muat ulang</span>
              </button>
            </div>

            <div class="seg-tabs" role="tablist">
              <button type="button" role="tab" class={`seg-tab ${histTab === 'sales' ? 'active' : ''}`} onClick={() => setHistTab('sales')}>
                Penjualan {hist ? `(${hist.s.length})` : ''}
              </button>
              <button type="button" role="tab" class={`seg-tab ${histTab === 'expenses' ? 'active' : ''}`} onClick={() => setHistTab('expenses')}>
                Pengeluaran {hist ? `(${hist.x.length})` : ''}
              </button>
            </div>

            {histLoading && !hist ? (
              <div class="hist-list">
                {[1, 2, 3].map(i => <div key={i} class="skeleton" style="height:88px;" />)}
              </div>
            ) : histErr ? (
              <div class="banner-error">
                <span class="t-body-sm">{histErr}</span>
                <button type="button" class="btn btn-danger btn-sm" style="align-self:flex-start;" onClick={() => loadHist(page)}>Coba lagi</button>
              </div>
            ) : hist && histTab === 'sales' ? (
              !hist.s.length ? (
                <div class="empty-state">
                  <Icon name="receipt" size={30} className="muted" />
                  <p class="t-title">Belum ada penjualan</p>
                  <p class="t-body-sm muted">Transaksi penjualan pada halaman ini masih kosong.</p>
                </div>
              ) : (
                <div class="hist-list">
                  {hist.s.map(s => {
                    const st = STATUS_INFO[s.status] || { label: s.status, cls: 'badge-neutral' };
                    return (
                      <article class="hist-card" key={s._id}>
                        <div class="hist-top">
                          <div style="display:flex;flex-direction:column;gap:2px;">
                            <span class="t-mono-md">{rp(s.total)}</span>
                            <span class="t-mono-sm muted">{wibDateTime(s.at)}</span>
                          </div>
                          <div class="hist-badges">
                            <span class="badge badge-neutral">{s.metode === 'grab' && s.platform ? s.platform : (METODE_LABELS[s.metode] || s.metode)}</span>
                            <span class={`badge ${st.cls}`}>{st.label}</span>
                          </div>
                        </div>
                        <p class="t-body-sm muted">{s.items.map(i => `${i.nama} ×${i.qty}`).join(', ')}</p>
                        {s.hargaBeda && owner && (
                          <span class="badge badge-warning" style="align-self:flex-start;">
                            <Icon name="alert" size={13} /> Harga berbeda dari master
                          </span>
                        )}
                        {(!owner && s.status === 'ok') && (
                          <div class="hist-actions">
                            <button type="button" class="btn btn-secondary btn-sm" onClick={async () => {
                              try { await api(`/sales/${s._id}/void-request`, {}); showToast('Pengajuan batal dikirim'); loadHist(page); }
                              catch (x) { showToast(x.message); }
                            }}>Ajukan batal</button>
                          </div>
                        )}
                        {owner && s.status !== 'batal' && (
                          <div class="hist-actions">
                            <button type="button" class="btn btn-secondary btn-sm" onClick={() => setEditingSale(s)}>Ubah</button>
                            {s.status === 'minta-batal' && (
                              <button type="button" class="btn btn-secondary btn-sm" onClick={async () => {
                                await api(`/sales/${s._id}/void`, { tolak: true });
                                showToast('Pembatalan ditolak');
                                loadHist(page);
                              }}>Tolak batal</button>
                            )}
                            <button type="button" class="btn btn-secondary btn-sm text-error" onClick={() => setConfirmVoid(s)}>Batalkan</button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )
            ) : hist && histTab === 'expenses' ? (
              !hist.x.length ? (
                <div class="empty-state">
                  <Icon name="receipt" size={30} className="muted" />
                  <p class="t-title">Belum ada pengeluaran</p>
                  <p class="t-body-sm muted">Catatan pengeluaran pada halaman ini masih kosong.</p>
                </div>
              ) : (
                <div class="hist-list">
                  {hist.x.map(x => (
                    <article class="hist-card" key={x._id}>
                      <div class="hist-top">
                        <div style="display:flex;flex-direction:column;gap:2px;">
                          <span class="t-body fw-600">{x.keterangan}</span>
                          <span class="t-mono-sm muted">{wibDateTime(x.at)}</span>
                        </div>
                        <span class="t-mono-md text-error">-{rp(x.jumlah)}</span>
                      </div>
                      <span class="badge badge-neutral" style="align-self:flex-start;">{KATEGORI_LABELS[x.kategori] || x.kategori}</span>
                    </article>
                  ))}
                </div>
              )
            ) : null}

            {hist && (
              <div class="pager">
                <button type="button" class="btn btn-secondary btn-sm" disabled={page < 2 || histLoading} onClick={() => loadHist(page - 1)}>Sebelumnya</button>
                <span class="t-mono-sm muted">Hal. {page}</span>
                <button type="button" class="btn btn-secondary btn-sm" disabled={histLoading} onClick={() => loadHist(page + 1)}>Berikutnya</button>
              </div>
            )}
          </section>
        )}

        {/* TAB: SHIFT */}
        {tab === 'shift' && (
          <section aria-label="Kelola shift dan akun" style="display:flex;flex-direction:column;gap:12px;">
            <div class="card-low" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div>
                <p class="t-body fw-600">{me.nama}</p>
                <p class="t-body-sm muted">{owner ? 'Owner' : 'Karyawan'} • {activeBranchName}</p>
              </div>
              <span class={`badge ${shift ? 'badge-success' : 'badge-warning'}`}>
                {shift ? 'Shift aktif' : 'Belum buka'}
              </span>
            </div>

            {!shift ? (
              <div class="card" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <h1 class="t-h2">Buka Shift</h1>
                  <p class="t-body-sm muted">Isi stok awal donat dan uang kembalian laci sebelum berjualan.</p>
                </div>
                <form class="form-stack" onSubmit={handleOpenShift}>
                  {owner && (
                    <div class="field">
                      <label for="shift-branch">Cabang bertugas</label>
                      <select id="shift-branch" class="select" value={activeBranchId} onChange={e => setBranch(e.target.value)} required>
                        {branches.map(b => <option key={b._id} value={b._id}>{b.nama}</option>)}
                      </select>
                    </div>
                  )}
                  <div class="field">
                    <label for="shift-dibawa">Donat dibawa (pcs)</label>
                    <input id="shift-dibawa" class="input input-mono" name="dibawa" type="number" min="0" inputmode="numeric" placeholder="Contoh: 120" required />
                  </div>
                  <div class="field">
                    <label for="shift-kas-awal">Uang kembalian awal (Rp)</label>
                    <input id="shift-kas-awal" class="input input-mono" name="kasAwal" type="number" min="0" inputmode="numeric" placeholder="Contoh: 100000" required />
                  </div>
                  <button type="submit" class="btn btn-primary btn-lg btn-full" style="margin-top:4px;">Buka shift</button>
                </form>
              </div>
            ) : (
              <div class="card" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <h1 class="t-h2">Tutup Shift</h1>
                  <p class="t-body-sm muted">
                    Hitung sisa donat, donat rusak, dan total uang tunai di laci saat selesai bertugas.
                  </p>
                </div>
                <form class="form-stack" onSubmit={e => setConfirmClose(values(e))}>
                  <div class="field">
                    <label for="shift-sisa">Sisa donat (pcs)</label>
                    <input id="shift-sisa" class="input input-mono" name="sisa" type="number" min="0" inputmode="numeric" placeholder="0" required />
                  </div>
                  <div class="field">
                    <label for="shift-rusak">Donat rusak (pcs)</label>
                    <input id="shift-rusak" class="input input-mono" name="rusak" type="number" min="0" inputmode="numeric" placeholder="0" required />
                  </div>
                  <div class="field">
                    <label for="shift-kas-akhir">Uang di laci (Rp)</label>
                    <input id="shift-kas-akhir" class="input input-mono" name="kasAkhir" type="number" min="0" inputmode="numeric" placeholder="0" required />
                  </div>
                  <button type="submit" class="btn btn-primary btn-lg btn-full" style="margin-top:4px;">Tutup shift</button>
                </form>
              </div>
            )}

            <div class="card" style="display:flex;flex-direction:column;gap:8px;">
              {owner && (
                <button type="button" class="btn btn-secondary btn-full" onClick={onOwner}>
                  <Icon name="dashboard" size={18} />
                  <span>Buka Panel Owner</span>
                </button>
              )}
              <button type="button" class="btn btn-secondary btn-full text-error" onClick={onLogout}>
                <Icon name="logout" size={18} />
                <span>Logout dari akun</span>
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Dock: Cart & Payment (only in Kasir tab with open shift) + Bottom Navigation */}
      <div class="pos-bottom-dock">
        {tab === 'kasir' && shift && (
          <>
            <div class="cart-panel" aria-label="Keranjang">
              <div class="cart-head">
                <span class="t-label-sm muted">Keranjang ({totalQty} item)</span>
                {items.length > 0 && (
                  <button type="button" class="btn-ghost t-label-sm" onClick={() => { setCart({}); setQtyDraft({}); }}>Kosongkan</button>
                )}
              </div>
              {!items.length ? (
                <p class="t-body-sm muted" style="padding:2px 0 4px;">Ketuk produk di atas untuk menambah ke keranjang.</p>
              ) : (
                items.map(i => (
                  <div class="cart-row" key={i.productId}>
                    <div class="cart-row-info">
                      <span class="cart-row-name">{i.nama}</span>
                      <span class="cart-row-sub">{rp(i.qty * i.harga)}</span>
                    </div>
                    <div class="cart-qty-ctrl">
                      <button type="button" class="btn-icon-sq" aria-label={`Kurangi ${i.nama}`} onClick={() => add({ _id: i.productId, nama: i.nama, harga: i.harga }, -1)}>
                        <Icon name="minus" size={16} />
                      </button>
                      <input
                        type="text"
                        class="cart-qty-input"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={5}
                        aria-label={`Jumlah ${i.nama}`}
                        value={qtyDraft[i.productId] ?? String(i.qty)}
                        onFocus={e => e.currentTarget.select()}
                        onInput={e => setQtyInput(i, e.currentTarget.value)}
                        onBlur={() => commitQtyInput(i.productId)}
                        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      />
                      <button type="button" class="btn-icon-sq" aria-label={`Tambah ${i.nama}`} onClick={() => add({ _id: i.productId, nama: i.nama, harga: i.harga }, 1)}>
                        <Icon name="plus" size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div class="pay-panel">
              <div class="method-grid" role="group" aria-label="Metode pembayaran">
                <button type="button" class={`method-btn ${metode === 'cash' ? 'active' : ''}`} onClick={() => { setMetode('cash'); setShowPlatforms(false); }}>
                  <Icon name="cash" size={16} />
                  <span>Cash</span>
                </button>
                <button type="button" class={`method-btn ${metode === 'qris' ? 'active' : ''}`} onClick={() => { setMetode('qris'); setShowPlatforms(false); }}>
                  <Icon name="qr" size={16} />
                  <span>QRIS</span>
                </button>
                <button type="button" class={`method-btn ${metode === 'grab' ? 'active' : ''}`} onClick={() => {
                  setMetode('grab');
                  if (branchPlatforms.length > 0) {
                    if (!platformId || !branchPlatforms.some(p => p._id === platformId)) setPlatformId(branchPlatforms[0]._id);
                    setShowPlatforms(v => metode === 'grab' ? !v : true);
                  }
                }}>
                  <Icon name="bike" size={16} />
                  <span>{metode === 'grab' && selectedPlatform ? selectedPlatform.nama : (branchPlatforms.length > 0 ? 'Grab / Online' : 'Grab')}</span>
                </button>
              </div>
              {showPlatforms && branchPlatforms.length > 0 && (
                <div class="delivery-submenu" role="group" aria-label="Pilih platform delivery">
                  <span class="t-label-sm muted" style="margin-right:2px;">Platform:</span>
                  {branchPlatforms.map(p => (
                    <button
                      key={p._id}
                      type="button"
                      class={`platform-chip ${selectedPlatform?._id === p._id ? 'active' : ''}`}
                      onClick={() => { setMetode('grab'); setPlatformId(p._id); }}
                    >
                      {p.nama}
                    </button>
                  ))}
                </div>
              )}
              <div class="pay-total-row">
                <div class="pay-total-col">
                  <span class="t-label-sm muted">Total tagihan</span>
                  <span class="t-mono-lg">{rp(total)}</span>
                </div>
                <button type="button" class="btn btn-primary btn-lg" disabled={!items.length} onClick={pay}>
                  Simpan penjualan
                </button>
              </div>
            </div>
          </>
        )}

        <nav class="pos-nav" aria-label="Navigasi karyawan">
          {[
            ['kasir', 'Kasir', 'pos'],
            ['biaya', 'Biaya', 'receipt'],
            ['riwayat', 'Riwayat', 'history'],
            ['shift', 'Shift', 'clock']
          ].map(([k, label, ico]) => (
            <button key={k} type="button" class={`pos-nav-btn ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
              <Icon name={ico} size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {confirmClose && (
        <ConfirmModal
          title="Tutup shift sekarang?"
          body="Pastikan sisa donat, donat rusak, dan uang di laci sudah sesuai hitungan fisik."
          confirmLabel="Ya, tutup shift"
          onCancel={() => setConfirmClose(null)}
          onConfirm={handleCloseShiftSubmit}
        />
      )}

      {confirmVoid && (
        <ConfirmModal
          title="Batalkan transaksi?"
          body={`Transaksi senilai ${rp(confirmVoid.total)} akan ditandai batal.`}
          confirmLabel="Ya, batalkan"
          danger
          onCancel={() => setConfirmVoid(null)}
          onConfirm={async () => {
            await api(`/sales/${confirmVoid._id}/void`, {});
            setConfirmVoid(null);
            showToast('Transaksi dibatalkan');
            loadHist(page);
          }}
        />
      )}

      {editingSale && (
        <EditSaleModal
          sale={editingSale}
          platforms={platforms}
          onClose={() => setEditingSale(null)}
          onSaved={() => {
            setEditingSale(null);
            showToast('Penjualan diperbarui');
            loadHist(page);
          }}
        />
      )}
    </div>
  );
}

const root = document.getElementById('app');
root.textContent = '';
render(<App />, root);
