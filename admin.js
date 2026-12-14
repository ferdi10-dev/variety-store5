/* ============================================
   admin.js - Login, dashboard, grafik, upload, laporan, nota PDF
============================================ */

const charts = {};
let reportData = null;

/* ---------- Login ---------- */
async function openLogin() {
  // jika token masih sah, langsung ke dashboard
  if (getToken()) {
    try {
      await api('/me', { auth: true });
      return enterDashboard();
    } catch (e) { setToken(null); }
  }
  document.getElementById('adminPass').value = '';
  openModal('loginModal');
  document.getElementById('adminPass').focus();
}

async function doLogin() {
  const input = document.getElementById('adminPass');
  const pass = input.value;
  if (!pass) return toast('Masukkan password.', 'error');
  try {
    const r = await api('/login', { method: 'POST', body: { password: pass } });
    setToken(r.token);
    input.value = '';
    closeModal('loginModal');
    enterDashboard();
  } catch (e) {
    toast(e.message, 'error');
  }
}

function enterDashboard() {
  openModal('dashModal');
  const firstTab = document.querySelector('.dash-tab');
  switchTab('overview', firstTab);
  loadCategories();
}

/* ---------- Tab ---------- */
function switchTab(id, btn) {
  document.querySelectorAll('.dash-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.getElementById(id).classList.add('active');

  const loaders = {
    overview: loadOverview,
    adminProducts: loadAdminProducts,
    report: initReport,
    integrations: loadSettingsForm
  };
  if (loaders[id]) loaders[id]().catch(handleAdminError);
}

function handleAdminError(e) {
  toast(e.message, 'error');
  if (!getToken()) { closeModal('dashModal'); openLogin(); }
}

/* ---------- Overview & grafik ---------- */
function drawChart(key, canvasId, config) {
  if (charts[key]) charts[key].destroy();
  const ctx = document.getElementById(canvasId);
  if (!ctx || typeof Chart === 'undefined') return;
  charts[key] = new Chart(ctx, config);
}

function trendText(el, current, previous, label) {
  const e = document.getElementById(el);
  if (previous > 0) {
    const pct = ((current - previous) / previous * 100);
    const up = pct >= 0;
    e.style.color = up ? 'var(--success)' : 'var(--danger)';
    e.innerHTML = '<i class="fas fa-arrow-' + (up ? 'up' : 'down') + '"></i> ' +
      (up ? '+' : '') + pct.toFixed(1) + '% ' + label;
  } else {
    e.style.color = 'var(--gray)';
    e.textContent = label;
  }
}

async function loadOverview() {
  const s = await api('/stats', { auth: true });
  document.getElementById('totalSales').textContent = rupiah(s.total_sales);
  document.getElementById('totalTx').textContent = s.total_tx.toLocaleString('id-ID');
  document.getElementById('totalProd').textContent = s.total_products;
  document.getElementById('totalPending').textContent = s.pending_orders;

  const m = s.monthly;
  const cur = m[m.length - 1] || { total: 0, count: 0 };
  const prev = m[m.length - 2] || { total: 0, count: 0 };
  trendText('salesTrend', cur.total, prev.total, 'vs bulan lalu (bulan ini masih berjalan)');
  trendText('txTrend', cur.count, prev.count, 'vs bulan lalu (bulan ini masih berjalan)');
  document.getElementById('prodTrend').textContent = 'Stok menipis: ' + s.low_stock + ' produk';
  document.getElementById('prodTrend').style.color = s.low_stock ? 'var(--danger)' : 'var(--success)';
  document.getElementById('pendingTrend').textContent = s.pending_orders ? 'Perlu dikonfirmasi' : 'Semua beres';
  document.getElementById('pendingTrend').style.color = s.pending_orders ? 'var(--accent)' : 'var(--success)';

  const palette = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#ef4444'];

  drawChart('sales', 'salesChart', {
    type: 'bar',
    data: {
      labels: m.map(x => x.label),
      datasets: [{
        label: 'Penjualan (Rp)',
        data: m.map(x => x.total),
        backgroundColor: '#6366f1',
        borderRadius: 8
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false },
        tooltip: { callbacks: { label: c => rupiah(c.parsed.y) } } },
      scales: { y: { beginAtZero: true, ticks: { callback: v => 'Rp ' + (v / 1000) + 'rb' } } }
    }
  });

  drawChart('cat', 'categoryChart', {
    type: 'doughnut',
    data: {
      labels: s.categories.map(c => c.category),
      datasets: [{ data: s.categories.map(c => c.total), backgroundColor: palette, borderWidth: 2 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' },
        tooltip: { callbacks: { label: c => c.label + ': ' + rupiah(c.parsed) } } }
    }
  });

  drawChart('top', 'topChart', {
    type: 'bar',
    data: {
      labels: s.top_products.map(p => p.name),
      datasets: [{ label: 'Terjual (pcs)', data: s.top_products.map(p => p.qty),
        backgroundColor: '#ec4899', borderRadius: 8 }]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  });
}

/* ---------- Produk (admin) ---------- */
async function loadCategories() {
  try {
    const cats = await api('/categories');
    document.getElementById('pCategory').innerHTML =
      cats.map(c => '<option value="' + c.id + '">' + escapeHtml(c.name) + '</option>').join('');
  } catch (e) { /* diabaikan, form tetap tampil */ }
}

async function loadAdminProducts() {
  const list = await api('/products');
  document.getElementById('productCount').textContent = list.length;
  const box = document.getElementById('adminProductList');
  if (!list.length) {
    box.innerHTML = '<div class="empty-state"><i class="fas fa-box-open"></i>Belum ada produk.</div>';
    return;
  }
  box.innerHTML = list.map(p => {
    const img = p.image
      ? '<img src="' + encodeURI(p.image).replace(/'/g, '%27') + '" alt="' + escapeHtml(p.name) + '" loading="lazy">'
      : '<div class="pi-ph"><i class="fas ' + (VS.CATEGORY_ICONS[p.category] || 'fa-tag') + '"></i></div>';
    return '<div class="product-item">' + img +
      '<button class="del-btn" title="Hapus produk" onclick="deleteProduct(' + p.id + ')"><i class="fas fa-trash"></i></button>' +
      '<div class="pi-body"><h4>' + escapeHtml(p.name) + '</h4>' +
      '<div class="pi-price">' + rupiah(p.price) + '</div>' +
      '<span class="pi-cat">' + escapeHtml(p.category) + '</span>' +
      '<div class="pi-meta">Stok: ' + p.stock + ' · Terjual: ' + p.sold +
      (p.barcode ? '<br>Barcode: ' + escapeHtml(p.barcode) : '') + '</div></div></div>';
  }).join('');
}

async function deleteProduct(id) {
  if (!confirm('Hapus produk ini? Tindakan tidak dapat dibatalkan.')) return;
  try {
    await api('/products/' + id, { method: 'DELETE', auth: true });
    toast('Produk dihapus.', 'success');
    loadAdminProducts();
    loadProducts();
  } catch (e) { handleAdminError(e); }
}

function previewFile(input) {
  const img = document.getElementById('previewImg');
  const label = document.getElementById('fileLabel');
  const f = input.files[0];
  if (!f) { img.style.display = 'none'; return; }
  if (f.size > 5 * 1024 * 1024) {
    input.value = '';
    img.style.display = 'none';
    return toast('Ukuran foto maksimal 5 MB.', 'error');
  }
  label.textContent = f.name;
  const r = new FileReader();
  r.onload = e => { img.src = e.target.result; img.style.display = 'inline-block'; };
  r.readAsDataURL(f);
}

async function submitProduct(ev) {
  ev.preventDefault();
  const btn = document.getElementById('productSubmit');
  const fd = new FormData();
  fd.append('name', document.getElementById('pName').value.trim());
  fd.append('category_id', document.getElementById('pCategory').value);
  fd.append('price', document.getElementById('pPrice').value);
  fd.append('old_price', document.getElementById('pOldPrice').value);
  fd.append('stock', document.getElementById('pStock').value);
  fd.append('badge', document.getElementById('pBadge').value.trim());
  fd.append('barcode', document.getElementById('pBarcode').value.trim());
  fd.append('description', document.getElementById('pDesc').value.trim());
  const file = document.getElementById('pImage').files[0];
  if (file) fd.append('image', file);

  btn.disabled = true;
  try {
    await api('/products', { method: 'POST', body: fd, auth: true });
    toast('Produk berhasil disimpan.', 'success');
    document.getElementById('productForm').reset();
    document.getElementById('previewImg').style.display = 'none';
    document.getElementById('fileLabel').textContent =
      'Klik untuk pilih foto produk (JPG, PNG, WEBP, GIF - maks. 5 MB)';
    loadProducts();
  } catch (e) { handleAdminError(e); }
  btn.disabled = false;
}

/* ---------- Laporan bulanan ---------- */
async function initReport() {
  const m = document.getElementById('reportMonth');
  if (!m.value) {
    const d = new Date();
    m.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  await loadReport();
}

async function loadReport() {
  const month = document.getElementById('reportMonth').value;
  if (!month) return;
  try {
    reportData = await api('/report?month=' + encodeURIComponent(month), { auth: true });
  } catch (e) { return handleAdminError(e); }
  const r = reportData;
  document.getElementById('rpSales').textContent = rupiah(r.total_sales);
  document.getElementById('rpCount').textContent = r.completed_count;
  document.getElementById('rpAvg').textContent = rupiah(r.completed_count ? Math.round(r.total_sales / r.completed_count) : 0);

  const body = document.getElementById('reportBody');
  if (!r.orders.length) {
    body.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--gray);padding:2rem">Belum ada pesanan pada bulan ini.</td></tr>';
    return;
  }
  body.innerHTML = r.orders.map(o => {
    const items = o.items.map(i => escapeHtml(i.product_name) + ' x' + i.qty).join(', ');
    const actions =
      (o.status === 'pending'
        ? '<button class="ok" onclick="setOrderStatus(' + o.id + ',\'selesai\')">Selesai</button>' +
          '<button class="no" onclick="setOrderStatus(' + o.id + ',\'batal\')">Batal</button>'
        : '') +
      '<button onclick="printReceipt(' + o.id + ')"><i class="fas fa-print"></i> Nota</button>';
    return '<tr><td>' + escapeHtml(o.invoice_no) + '</td><td>' + formatDate(o.created_at) + '</td><td>' +
      escapeHtml(o.customer_name) + '</td><td>' + items + '</td><td>' + rupiah(o.total) +
      '</td><td><span class="status ' + o.status + '">' + o.status + '</span></td>' +
      '<td><div class="row-actions">' + actions + '</div></td></tr>';
  }).join('');
}

async function setOrderStatus(id, status) {
  const msg = status === 'selesai' ? 'Tandai pesanan ini selesai? Stok akan dikurangi.' : 'Batalkan pesanan ini?';
  if (!confirm(msg)) return;
  try {
    await api('/orders/' + id + '/status', { method: 'PATCH', body: { status }, auth: true });
    toast('Status pesanan diperbarui.', 'success');
    await loadReport();
    loadProducts();
  } catch (e) { handleAdminError(e); }
}

async function downloadReportCSV() {
  const month = document.getElementById('reportMonth').value;
  if (!month) return;
  try {
    const res = await api('/report.csv?month=' + encodeURIComponent(month), { auth: true, raw: true });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'laporan-penjualan-' + month + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch (e) { handleAdminError(e); }
}

/* ---------- PDF: nota & laporan (jsPDF) ---------- */
function newPdf() {
  if (!window.jspdf) { toast('Library PDF belum termuat. Periksa koneksi internet.', 'error'); return null; }
  return new window.jspdf.jsPDF({ unit: 'mm', format: 'a5' });
}

function printReceipt(id) {
  const o = reportData && reportData.orders.find(x => x.id === id);
  if (!o) return;
  const doc = newPdf();
  if (!doc) return;
  const s = VS.state.settings;
  let y = 15;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text((s.store_name || 'VARIETY STORE').toUpperCase(), 74, y, { align: 'center' });
  y += 6; doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  if (s.address) { doc.text(s.address, 74, y, { align: 'center' }); y += 5; }
  if (s.phone) { doc.text('Telp: ' + s.phone, 74, y, { align: 'center' }); y += 5; }
  doc.line(10, y, 138, y); y += 7;

  doc.setFontSize(10);
  doc.text('No. Nota : ' + o.invoice_no, 10, y); y += 5;
  doc.text('Tanggal  : ' + formatDate(o.created_at), 10, y); y += 5;
  doc.text('Pelanggan: ' + o.customer_name, 10, y); y += 5;
  doc.text('Status   : ' + o.status.toUpperCase(), 10, y); y += 4;
  doc.line(10, y, 138, y); y += 6;

  doc.setFont('helvetica', 'bold');
  doc.text('Item', 10, y); doc.text('Qty', 85, y, { align: 'right' });
  doc.text('Harga', 108, y, { align: 'right' }); doc.text('Subtotal', 138, y, { align: 'right' });
  doc.setFont('helvetica', 'normal'); y += 5;
  o.items.forEach(i => {
    const name = doc.splitTextToSize(i.product_name, 62);
    doc.text(name, 10, y);
    doc.text(String(i.qty), 85, y, { align: 'right' });
    doc.text(rupiah(i.price), 108, y, { align: 'right' });
    doc.text(rupiah(i.price * i.qty), 138, y, { align: 'right' });
    y += 5 * name.length;
  });
  y += 1; doc.line(10, y, 138, y); y += 6;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
  doc.text('TOTAL', 10, y); doc.text(rupiah(o.total), 138, y, { align: 'right' });
  y += 12; doc.setFont('helvetica', 'italic'); doc.setFontSize(9);
  doc.text('Terima kasih sudah berbelanja di ' + (s.store_name || 'Variety Store') + '!', 74, y, { align: 'center' });
  doc.save('nota-' + o.invoice_no + '.pdf');
}

function downloadReportPDF() {
  if (!reportData) return toast('Muat laporan dulu.', 'error');
  const doc = newPdf();
  if (!doc) return;
  const r = reportData;
  const s = VS.state.settings;
  let y = 15;
  const header = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
    doc.text('Laporan Penjualan ' + (s.store_name || 'Variety Store'), 10, y); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text('Periode: ' + r.month_label, 10, y); y += 8;
  };
  header();
  doc.setFont('helvetica', 'bold');
  doc.text('Omzet: ' + rupiah(r.total_sales), 10, y); y += 5;
  doc.text('Transaksi selesai: ' + r.completed_count, 10, y); y += 8;

  doc.setFontSize(9);
  doc.text('Invoice', 10, y); doc.text('Tanggal', 50, y); doc.text('Pelanggan', 75, y);
  doc.text('Status', 112, y); doc.text('Total', 138, y, { align: 'right' });
  y += 2; doc.line(10, y, 138, y); y += 5;
  doc.setFont('helvetica', 'normal');
  r.orders.forEach(o => {
    if (y > 190) { doc.addPage(); y = 15; }
    doc.text(o.invoice_no, 10, y);
    doc.text(formatDate(o.created_at), 50, y);
    doc.text(doc.splitTextToSize(o.customer_name, 34)[0], 75, y);
    doc.text(o.status, 112, y);
    doc.text(rupiah(o.total), 138, y, { align: 'right' });
    y += 5;
  });
  if (r.by_product.length) {
    if (y > 170) { doc.addPage(); y = 15; }
    y += 6; doc.setFont('helvetica', 'bold'); doc.text('Rekap per Produk (transaksi selesai)', 10, y); y += 6;
    doc.setFont('helvetica', 'normal');
    r.by_product.forEach(p => {
      if (y > 195) { doc.addPage(); y = 15; }
      doc.text(doc.splitTextToSize(p.name, 80)[0], 10, y);
      doc.text(p.qty + ' pcs', 100, y, { align: 'right' });
      doc.text(rupiah(p.total), 138, y, { align: 'right' });
      y += 5;
    });
  }
  doc.save('laporan-penjualan-' + r.month + '.pdf');
}

/* ---------- Pengaturan & password ---------- */
async function loadSettingsForm() {
  const s = await api('/settings');
  const set = (id, v) => { document.getElementById(id).value = v || ''; };
  set('sName', s.store_name); set('sWa', s.wa_number); set('sAddress', s.address);
  set('sPhone', s.phone); set('sHours', s.hours); set('sEmail', s.email);
  set('sDrive', s.drive_url); set('sPhotos', s.photos_url); set('sMapsEmbed', s.maps_embed_url);
}

async function saveSettings(ev) {
  ev.preventDefault();
  const val = id => document.getElementById(id).value.trim();
  const body = {
    store_name: val('sName'), wa_number: val('sWa'), address: val('sAddress'),
    phone: val('sPhone'), hours: val('sHours'), email: val('sEmail'),
    drive_url: val('sDrive'), photos_url: val('sPhotos'), maps_embed_url: val('sMapsEmbed')
  };
  try {
    const s = await api('/settings', { method: 'PUT', body, auth: true });
    applySettings(s);
    toast('Pengaturan tersimpan.', 'success');
  } catch (e) { handleAdminError(e); }
}

async function changePassword(ev) {
  ev.preventDefault();
  try {
    await api('/password', {
      method: 'PUT', auth: true,
      body: { old_password: document.getElementById('pwOld').value,
              new_password: document.getElementById('pwNew').value }
    });
    ev.target.reset();
    toast('Password berhasil diganti.', 'success');
  } catch (e) { toast(e.message, 'error'); }
}
