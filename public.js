/* ============================================
   public.js - Halaman publik (navbar, produk, pesan WhatsApp)
============================================ */

/* ---------- Navbar & animasi ---------- */
function toggleMenu() {
  document.getElementById('navLinks').classList.toggle('active');
}

window.addEventListener('scroll', () => {
  document.getElementById('navbar').classList.toggle('scrolled', window.scrollY > 60);
});

document.querySelectorAll('.nav-links a').forEach(a =>
  a.addEventListener('click', () => document.getElementById('navLinks').classList.remove('active'))
);

function initReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach(el => el.classList.add('active'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('active'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12 });
  els.forEach(el => io.observe(el));
}

/* ---------- Pengaturan toko (dari database) ---------- */
function applySettings(s) {
  VS.state.settings = s;
  const wa = (s.wa_number || VS.DEFAULT_WA).replace(/\D/g, '');

  // semua tautan WhatsApp mengikuti nomor di database
  document.querySelectorAll('a[href*="wa.me/"]').forEach(a => {
    a.href = a.href.replace(/wa\.me\/\d+/, 'wa.me/' + wa);
  });
  const mapHref = (url, sel) => {
    if (!url) return;
    document.querySelectorAll(sel).forEach(a => { a.href = url; });
  };
  mapHref(s.drive_url, 'a[href="https://drive.google.com"]');
  mapHref(s.photos_url, 'a[href="https://photos.google.com"]');

  const setText = (id, v) => { const el = document.getElementById(id); if (el && v) el.textContent = v; };
  setText('storeAddress', s.address);
  setText('storeHours', s.hours);
  if (s.phone) {
    const p = document.getElementById('storePhone');
    if (p) { p.textContent = s.phone; p.href = 'tel:+' + s.phone.replace(/\D/g, ''); }
  }
  const setIconText = (id, icon, v) => {
    const el = document.getElementById(id);
    if (el && v) { el.innerHTML = '<i class="fas ' + icon + '"></i> ' + escapeHtml(v); }
  };
  setIconText('footAddress', 'fa-map-marker-alt', s.address);
  setIconText('footPhone', 'fa-phone', s.phone);
  setIconText('footEmail', 'fa-envelope', s.email);
  if (s.maps_embed_url) {
    const f = document.getElementById('mapFrame');
    if (f && f.src !== s.maps_embed_url) f.src = s.maps_embed_url;
  }
}

async function loadSettings() {
  try { applySettings(await api('/settings')); } catch (e) { /* pakai bawaan HTML */ }
}

/* ---------- Produk ---------- */
function productCard(p) {
  const icon = VS.CATEGORY_ICONS[p.category] || 'fa-tag';
  const hasDisc = p.old_price && p.old_price > p.price;
  const disc = hasDisc ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  const img = p.image
    ? '<div class="product-img" style="background-image:url(\'' + encodeURI(p.image).replace(/'/g, '%27') + '\')"'
    : '<div class="product-img placeholder"';
  const stars = Math.round(p.rating || 0);
  const out = p.stock <= 0;
  return (
    '<div class="product-card">' +
      img + ' role="img" aria-label="' + escapeHtml(p.name) + '">' +
        (p.image ? '' : '<i class="fas ' + icon + '"></i>') +
        (p.badge ? '<span class="product-badge">' + escapeHtml(p.badge) + '</span>' : '') +
        (hasDisc ? '<span class="product-discount">-' + disc + '%</span>' : '') +
      '</div>' +
      '<div class="product-body">' +
        '<span class="product-category">' + escapeHtml(p.category) + '</span>' +
        '<h3>' + escapeHtml(p.name) + '</h3>' +
        '<p class="desc">' + escapeHtml(p.description) + '</p>' +
        (p.sold > 0
          ? '<div class="product-rating">' +
              '★'.repeat(stars) + '☆'.repeat(5 - stars) +
              '<span>(' + Number(p.rating || 0).toFixed(1) + ') · ' + p.sold + ' terjual</span>' +
            '</div>'
          : '<div class="product-rating"><span style="margin-left:0">Produk baru</span></div>') +
        '<div class="product-footer">' +
          '<div class="price">' + rupiah(p.price) +
            (hasDisc ? '<small>' + rupiah(p.old_price) + '</small>' : '') + '</div>' +
          '<button class="btn-order" ' + (out ? 'disabled' : 'onclick="openOrder(' + p.id + ')"') + '>' +
            '<i class="fab fa-whatsapp"></i> ' + (out ? 'Habis' : 'Pesan') + '</button>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

function renderProducts() {
  const grid = document.getElementById('productsGrid');
  const f = VS.state.filter;
  const list = VS.state.products.filter(p => f === 'all' || p.category === f);
  grid.innerHTML = list.length
    ? list.map(productCard).join('')
    : '<div class="empty-state"><i class="fas fa-box-open"></i>Belum ada produk pada kategori ini.</div>';
}

async function loadProducts() {
  const grid = document.getElementById('productsGrid');
  try {
    VS.state.products = await api('/products');
    renderProducts();
    const sp = document.getElementById('statProducts');
    if (sp) sp.textContent = VS.state.products.length;
  } catch (e) {
    grid.innerHTML = '<div class="empty-state"><i class="fas fa-plug-circle-xmark"></i>' + escapeHtml(e.message) + '</div>';
  }
}

function filterMenu(cat, btn) {
  VS.state.filter = cat;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderProducts();
}

// klik kartu kategori -> filter + gulir ke daftar produk
function filterProduct(cat) {
  const btn = [...document.querySelectorAll('.filter-btn')].find(b => b.textContent.trim() === cat);
  filterMenu(cat, btn);
  document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
}

/* ---------- Pesan via WhatsApp ---------- */
function openOrder(id) {
  const p = VS.state.products.find(x => x.id === id);
  if (!p) return;
  VS.state.orderProduct = p;
  document.getElementById('orderProductInfo').textContent = p.name + ' - ' + rupiah(p.price);
  document.getElementById('orderQty').value = 1;
  document.getElementById('orderQty').max = Math.min(99, p.stock);
  updateOrderTotal();
  openModal('orderModal');
  document.getElementById('orderName').focus();
}

function updateOrderTotal() {
  const p = VS.state.orderProduct;
  if (!p) return;
  const q = Math.max(1, parseInt(document.getElementById('orderQty').value, 10) || 1);
  document.getElementById('orderTotal').textContent = 'Total: ' + rupiah(p.price * q);
}
document.getElementById('orderQty').addEventListener('input', updateOrderTotal);

async function submitOrder() {
  const p = VS.state.orderProduct;
  const name = document.getElementById('orderName').value.trim();
  const qty = parseInt(document.getElementById('orderQty').value, 10) || 0;
  if (!name) return toast('Isi nama Anda dulu ya.', 'error');
  if (qty < 1) return toast('Jumlah minimal 1.', 'error');

  // buka tab sekarang agar tidak diblokir popup blocker, URL diisi setelah API selesai
  const win = window.open('', '_blank');
  try {
    const o = await api('/orders', {
      method: 'POST',
      body: { customer_name: name, items: [{ product_id: p.id, qty }] }
    });
    const wa = (VS.state.settings.wa_number || VS.DEFAULT_WA).replace(/\D/g, '');
    const text =
      'Halo Variety Store, saya mau pesan:\n' +
      '- ' + p.name + ' x' + qty + '\n' +
      'Total: ' + rupiah(o.total) + '\n' +
      'Nama: ' + name + '\n' +
      'No. Pesanan: ' + o.invoice_no;
    const url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(text);
    if (win) win.location.href = url; else window.location.href = url;
    closeModal('orderModal');
    toast('Pesanan ' + o.invoice_no + ' tercatat. Lanjutkan di WhatsApp.', 'success');
    loadProducts();
  } catch (e) {
    if (win) win.close();
    toast(e.message, 'error');
  }
}

/* ---------- Init ---------- */
initReveal();
loadSettings();
loadProducts();
