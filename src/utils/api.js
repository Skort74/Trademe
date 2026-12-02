// src/utils/api.js
// Penghubung ke backend Flask. Secara default memakai path relatif same-origin
// ("/api/...", "/uploads/...") agar otomatis melewati rewrite Vercel (dan proxy
// package.json saat `npm start`), dan tetap bisa dioverride lewat REACT_APP_API_URL.

function resolveApiBase() {
  const raw = (process.env.REACT_APP_API_URL || "").trim().replace(/\/$/, "");
  if (!raw || raw === "/api") return "";
  if (
    typeof window !== "undefined" &&
    window.location &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1" &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw)
  ) {
    return "";
  }
  return raw;
}

export const API_BASE = resolveApiBase();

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
  if (API_BASE && url.startsWith(`${API_BASE}/uploads/`)) {
    return url.slice(API_BASE.length);
  }
  return url;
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
