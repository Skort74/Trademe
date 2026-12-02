function resolveApiBase() {
  const raw = (process.env.REACT_APP_API_URL || '').trim().replace(/\/$/, '');
  if (!raw || raw === '/api') return '';
  if (
    typeof window !== 'undefined' &&
    window.location &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw)
  ) {
    return '';
  }
  return raw;
}

const BASE = resolveApiBase();
const TOKEN_KEY = 'trademe_access_token';
const USER_KEY = 'treadme_user_data';

// ---------------------------------------------------------------------------
// Token & User Local Storage Management
// ---------------------------------------------------------------------------
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const getUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

export const setUser = (user) => {
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(USER_KEY);
  }
};

export const clearUser = () => localStorage.removeItem(USER_KEY);

// ---------------------------------------------------------------------------
// Prefix URL Gambar Statis
// ---------------------------------------------------------------------------
export const getImageUrl = (path) => {
  if (!path) return 'https://via.placeholder.com/400x300/e2e8f0/64748b?text=No+Image';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${BASE}${normalized}`;
};

// ---------------------------------------------------------------------------
// Base Request Helper (JSON & FormData Support)
// ---------------------------------------------------------------------------
export async function request(path, { method = 'GET', body, auth = false, isFormData = false } = {}) {
  const checkFormData = isFormData || (typeof FormData !== 'undefined' && body instanceof FormData);
  const headers = {};

  if (!checkFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const t = getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? (checkFormData ? body : JSON.stringify(body)) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch (e) {}

  if (!res.ok || (data && data.status === 'error')) {
    const err = new Error((data && data.message) || `HTTP ${res.status}`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data;
}

// ---------------------------------------------------------------------------
// API Client Collection
// ---------------------------------------------------------------------------
export const api = {
  // Health & Config
  health: () => request('/api/health'),
  paymentConfig: () => request('/api/config/pembayaran'),

  // Autentikasi
  login: async (email, password) => {
    const d = await request('/api/auth/login', { method: 'POST', body: { email, password } });
    if (d && d.access_token) setToken(d.access_token);
    if (d && d.data) setUser(d.data);
    return d;
  },
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  googleLogin: async (token) => {
    const d = await request('/api/auth/google', { method: 'POST', body: { token } });
    if (d && d.access_token) setToken(d.access_token);
    if (d && d.data) setUser(d.data);
    return d;
  },
  logout: () => {
    clearToken();
    clearUser();
  },

  // Barang
  barangList: (params = {}) => request('/api/barang?' + new URLSearchParams(params).toString()),
  barangDetail: (id) => request(`/api/barang/${id}`),
  uploadBarangPhoto: (id, formData) =>
    request(`/api/barang/${id}/photo`, { method: 'POST', body: formData, auth: true, isFormData: true }),

  // Transaksi & Checkout
  createTransaksi: (barang_id, metode_pembayaran) =>
    request('/api/transaksi', { method: 'POST', body: { barang_id, metode_pembayaran }, auth: true }),
  uploadBuktiBayar: (transaksiId, formData) =>
    request(`/api/transaksi/${transaksiId}/bukti-bayar`, { method: 'POST', body: formData, auth: true, isFormData: true }),
  transaksiDetail: (id) => request(`/api/transaksi/${id}`, { auth: true }),

  // Admin
  adminSummary: () => request('/api/admin/dashboard-summary', { auth: true }),

  // Negosiasi
  negosiasi: (path, opts) => request(`/api/negosiasi${path}`, { ...opts, auth: true }),

  // Catatan: Endpoint tukar barang belum diimplementasikan di backend Flask
  // tukar: (path, opts) => request(`/api/tukar${path}`, { ...opts, auth: true }),
};

export default api;
