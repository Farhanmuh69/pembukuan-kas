import { useState } from 'preact/hooks';
import { Icon } from './Icons';
import { api, rp } from './lib';

export function EditSaleModal({ sale, platforms = [], onClose, onSaved }) {
  const [metode, setMetode] = useState(sale.metode);
  const [platformId, setPlatformId] = useState(sale.platformId || '');
  const [items, setItems] = useState(sale.items.map(i => ({ ...i })));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const availablePlatforms = platforms.filter(p => !p.branchId || String(p.branchId) === String(sale.branchId));

  const updateQty = (idx, delta) => {
    setItems(list => list.map((it, i) => i === idx ? { ...it, qty: Math.max(0, it.qty + delta) } : it));
  };
  const validItems = items.filter(i => i.qty > 0);
  const total = validItems.reduce((a, i) => a + i.qty * i.harga, 0);

  const submit = async e => {
    e.preventDefault();
    if (!validItems.length) return setErr('Minimal 1 item harus tersisa.');
    setSaving(true); setErr('');
    try {
      await api('/sales/' + sale._id, {
        metode,
        platformId: metode === 'grab' ? (platformId || null) : null,
        items: validItems.map(i => ({ productId: i.productId, qty: i.qty }))
      }, 'PUT');
      onSaved();
    } catch (x) {
      setErr(x.message);
      setSaving(false);
    }
  };

  return (
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="edit-sale-title" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="modal-card">
        <div class="modal-head">
          <h2 id="edit-sale-title" class="t-h2">Ubah Penjualan</h2>
          <button type="button" class="btn-close" aria-label="Tutup dialog" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </div>

        <form class="form-stack" onSubmit={submit}>
          <div class="field">
            <label>Daftar item</label>
            <div class="card-low" style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
              {items.map((it, idx) => (
                <div class="cart-row" key={it.productId}>
                  <div class="cart-row-info">
                    <span class="cart-row-name fw-600">{it.nama}</span>
                    <span class="cart-row-sub">{rp(it.harga)} / item</span>
                  </div>
                  <div class="cart-qty-ctrl">
                    <button type="button" class="btn-icon-sq" aria-label={`Kurangi ${it.nama}`} onClick={() => updateQty(idx, -1)}>
                      <Icon name="minus" size={16} />
                    </button>
                    <span class="cart-qty-num">{it.qty}</span>
                    <button type="button" class="btn-icon-sq" aria-label={`Tambah ${it.nama}`} onClick={() => updateQty(idx, 1)}>
                      <Icon name="plus" size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div class="field">
            <label>Metode pembayaran</label>
            <div class="method-grid">
              {[['cash', 'Cash', 'cash'], ['qris', 'QRIS', 'qr'], ['grab', 'Grab / Online', 'bike']].map(([val, label, ico]) => (
                <button key={val} type="button" class={`method-btn ${metode === val ? 'active' : ''}`} onClick={() => setMetode(val)}>
                  <Icon name={ico} size={16} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {metode === 'grab' && availablePlatforms.length > 0 && (
            <div class="field">
              <label for="edit-sale-platform">Platform delivery</label>
              <select id="edit-sale-platform" class="select" value={platformId} onChange={e => setPlatformId(e.target.value)}>
                <option value="">Grab (potongan cabang)</option>
                {availablePlatforms.map(p => (
                  <option key={p._id} value={p._id}>{p.nama} ({p.pct}%)</option>
                ))}
              </select>
            </div>
          )}

          <div class="row-between" style="padding:6px 0;">
            <span class="t-label-sm muted">Total baru</span>
            <span class="t-mono-lg">{rp(total)}</span>
          </div>

          {err && <div class="banner-error"><span class="t-body-sm">{err}</span></div>}

          <div class="modal-foot">
            <button type="button" class="btn btn-secondary" onClick={onClose}>Batal</button>
            <button type="submit" class="btn btn-primary" disabled={saving || !validItems.length}>
              {saving ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
