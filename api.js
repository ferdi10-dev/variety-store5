/* ============================================
   api.js - Helper: fetch API, format, toast, modal
============================================ */

function getToken() {
  try { return sessionStorage.getItem(VS.TOKEN_KEY); } catch (e) { return null; }
}
function setToken(t) {
  try {
    if (t) sessionStorage.setItem(VS.TOKEN_KEY, t);
    else sessionStorage.removeItem(VS.TOKEN_KEY);
  } catch (e) { /* abaikan */ }
}

/** Panggil API. body boleh object (JSON) atau FormData. */
async function api(path, { method = 'GET', body, auth = false, raw = false } = {}) {
  const headers = {};
  const opts = { method, headers };
  if (auth) {
    const t = getToken();
    if (t) headers['Authorization'] = 'Bearer ' + t;
  }
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(VS.API + path, opts);
  } catch (e) {
    throw new Error('Tidak dapat terhubung ke server. Pastikan server sudah berjalan.');
  }
  if (res.status === 401 && auth) {
    setToken(null);
    throw new Error('Sesi berakhir, silakan login kembali.');
  }
  if (raw) {
    if (!res.ok) throw new Error('Gagal mengunduh data.');
    return res;
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* kosong */ }
  if (!res.ok) throw new Error((data && data.error) || 'Terjadi kesalahan (' + res.status + ')');
  return data;
}

function rupiah(n) {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}

function formatDate(s) {
  if (!s) return '-';
  const d = new Date(String(s).replace(' ', 'T'));
  if (isNaN(d)) return s;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

let toastTimer;
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3200);
}

function openModal(id) {
  document.getElementById(id).classList.add('active');
  document.body.style.overflow = 'hidden';
}
function closeModal(id) {
  document.getElementById(id).classList.remove('active');
  if (!document.querySelector('.modal.active')) document.body.style.overflow = '';
}

// Tutup modal dengan tombol Esc
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const open = document.querySelectorAll('.modal.active');
  if (open.length) closeModal(open[open.length - 1].id);
});
