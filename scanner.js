/* ============================================
   scanner.js - Scan barcode untuk cek harga / isi barcode produk
   - Kamera: library html5-qrcode (CDN)
   - Alat scanner USB / ketik manual: kolom input + Enter
============================================ */

let scanner = null;
let scanMode = 'price';       // 'price' = cek harga, 'fill' = isi kolom barcode di dashboard
let scanBusy = false;
let lastScan = { code: '', time: 0 };

function scanEl(id) { return document.getElementById(id); }

function showScanError(msg) {
  scanEl('scanResult').innerHTML = '<div class="res-err">' + escapeHtml(msg) + '</div>';
}

async function openScanner(mode) {
  scanMode = mode || 'price';
  scanEl('scanTitle').textContent = scanMode === 'fill' ? 'Scan Barcode Produk' : 'Cek Harga';
  scanEl('scanHint').textContent = scanMode === 'fill'
    ? 'Arahkan kamera ke barcode produk untuk mengisi kolom barcode.'
    : 'Arahkan kamera ke barcode produk, harga akan muncul otomatis.';
  scanEl('scanResult').innerHTML = '';
  scanEl('scanCode').value = '';
  openModal('scanModal');
  await startCamera();
  scanEl('scanCode').focus();
}

async function startCamera() {
  await stopCamera();
  const box = scanEl('scanReader');
  if (typeof Html5Qrcode === 'undefined') {
    box.style.display = 'none';
    return showScanError('Pemindai kamera belum termuat (butuh internet). Anda tetap bisa mengetik kode barcode di bawah.');
  }
  if (!window.isSecureContext || !navigator.mediaDevices) {
    box.style.display = 'none';
    return showScanError('Kamera hanya bisa dipakai lewat http://localhost:5000 atau alamat HTTPS. Anda tetap bisa mengetik atau men-scan kode ke kolom di bawah.');
  }
  box.style.display = 'block';
  try {
    const F = Html5QrcodeSupportedFormats;
    scanner = new Html5Qrcode('scanReader', {
      formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.QR_CODE],
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      verbose: false
    });
    await scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: (w, h) => ({ width: Math.floor(w * 0.85), height: Math.floor(Math.min(h, w) * 0.45) }) },
      onScanSuccess,
      () => { /* frame tanpa barcode: abaikan */ }
    );
  } catch (e) {
    box.style.display = 'none';
    scanner = null;
    const denied = /permission|denied|notallowed/i.test(String(e));
    showScanError(denied
      ? 'Izin kamera ditolak. Izinkan kamera di browser (ikon gembok di address bar), lalu buka lagi.'
      : 'Kamera tidak dapat dibuka. Anda tetap bisa mengetik kode barcode di bawah.');
  }
}

async function stopCamera() {
  if (!scanner) return;
  const s = scanner;
  scanner = null;
  try { if (s.isScanning) await s.stop(); } catch (e) { /* abaikan */ }
  try { s.clear(); } catch (e) { /* abaikan */ }
}

function closeScanner() { closeModal('scanModal'); }

// hentikan kamera setiap modal scan ditutup (tombol Tutup, Esc, dll.)
const _closeModal = window.closeModal;
window.closeModal = function (id) {
  if (id === 'scanModal') stopCamera();
  _closeModal(id);
};

function onScanSuccess(text) {
  const now = Date.now();
  if (text === lastScan.code && now - lastScan.time < 2500) return; // cegah baca ganda
  lastScan = { code: text, time: now };
  handleCode(text);
}

function submitManualCode() {
  const code = scanEl('scanCode').value.trim();
  if (!code) return showScanError('Isi kode barcode dulu.');
  handleCode(code);
  scanEl('scanCode').select();
}

scanEl('scanCode').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); submitManualCode(); }
});

async function handleCode(code) {
  if (scanBusy) return;
  scanBusy = true;
  try {
    if (scanMode === 'fill') {
      const field = document.getElementById('pBarcode');
      if (field) field.value = code;
      toast('Barcode terisi: ' + code, 'success');
      closeScanner();
      return;
    }
    const p = await api('/products/barcode/' + encodeURIComponent(code));
    showProductResult(p, code);
  } catch (e) {
    showScanError(e.message + ' (kode: ' + code + ')');
  } finally {
    scanBusy = false;
  }
}

function showProductResult(p, code) {
  const hasDisc = p.old_price && p.old_price > p.price;
  const stock = p.stock > 0 ? 'Stok tersedia: ' + p.stock : 'Stok habis';
  const canOrder = p.stock > 0 && VS.state.products.some(x => x.id === p.id);
  scanEl('scanResult').innerHTML =
    '<div class="res-card">' +
      '<div class="res-name">' + escapeHtml(p.name) + '</div>' +
      '<div class="res-meta">' + escapeHtml(p.category) + ' · ' + escapeHtml(code) + '</div>' +
      '<div class="res-price">' + rupiah(p.price) +
        (hasDisc ? '<small>' + rupiah(p.old_price) + '</small>' : '') + '</div>' +
      '<div class="res-meta">' + stock + '</div>' +
      (canOrder
        ? '<button class="btn-wa" style="margin-top:0.8rem;width:100%;padding:0.8rem;border:none;border-radius:12px;color:white;cursor:pointer;font-weight:600" ' +
          'onclick="orderFromScan(' + p.id + ')"><i class="fab fa-whatsapp"></i> Pesan via WhatsApp</button>'
        : '') +
    '</div>';
}

function orderFromScan(id) {
  closeScanner();
  openOrder(id);
}
