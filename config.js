/* ============================================
   config.js - Konfigurasi sisi klien
============================================ */
window.VS = {
  API: '/api',
  TOKEN_KEY: 'vs_admin_token',
  DEFAULT_WA: '6281234567890',
  // ikon placeholder bila produk belum punya foto
  CATEGORY_ICONS: {
    'Alat Tulis': 'fa-pen-fancy',
    'Aksesoris': 'fa-gem',
    'Kosmetik': 'fa-spa',
    'Mainan': 'fa-gamepad',
    'Elektronik': 'fa-plug',
    'Perawatan': 'fa-pump-soap'
  },
  state: {
    settings: {},
    products: [],
    filter: 'all',
    orderProduct: null
  }
};
