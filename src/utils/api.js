// src/utils/api.js
// Penghubung ke backend Flask. Alamat default localhost:5001 (docker compose),
// bisa diganti lewat REACT_APP_API_URL tanpa mengubah kode.

export const API_BASE = (process.env.REACT_APP_API_URL || "http://localhost:5001").replace(/\/$/, "");

/**
 * Ubah path file dari backend ("/uploads/...") menjadi URL lengkap.
 * Gambar bawaan frontend ("/images/...") dan data:/http: dibiarkan.
 */
export function assetUrl(path) {
  if (!path) return "";
  return path.startsWith("/uploads/") ? `${API_BASE}${path}` : path;
}

/** Kebalikan assetUrl: URL lengkap backend → path "/uploads/..." untuk disimpan di database */
export function serverPath(url) {
  if (!url) return url;
  return url.startsWith(`${API_BASE}/uploads/`) ? url.slice(API_BASE.length) : url;
}

/**
 * Panggil backend. Mengembalikan { ok, status, data }.
 * Melempar error hanya bila backend tidak bisa dihubungi (mati / jaringan putus),
 * supaya pemanggil bisa memakai cadangan lokal.
 */
export async function apiRequest(path, { method = "GET", body, token } = {}) {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  let data = {};
  try {
    data = await response.json();
  } catch (e) {}
  return { ok: response.ok, status: response.status, data };
}
