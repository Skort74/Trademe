// src/utils/auth.js
// Akun & sesi TradeMe. Login, daftar, dan profil memakai backend (lihat loginAccount,
// registerAccount, updateCurrentUser). Daftar akun di localStorage tetap diisi sebagai
// cache untuk fitur yang belum tersambung ke backend (mis. Panel Admin → Pengguna),
// dan jadi cadangan bila backend tidak bisa dihubungi.

import { apiRequest, assetUrl } from "./api";

const STORAGE_KEY_USERS = "treadme_registered_users";
const STORAGE_KEY_CURRENT_USER = "treadme_current_user";

// Default seed accounts for testing out-of-the-box
export const DEFAULT_USERS = [
  {
    fullName: "Admin TradeMe",
    email: "admin@treadme.com",
    username: "admin",
    password: "admin123",
    role: "admin",
  },
  {
    fullName: "Budi Santoso",
    email: "budi@treadme.com",
    username: "budi",
    password: "password123",
    role: "user",
  },
  {
    fullName: "Siti Rahma",
    email: "siti@gmail.com",
    username: "siti",
    password: "password123",
    role: "user",
  },
];

/**
 * Retrieve list of registered users from localStorage (or fallback to defaults)
 */
export function getRegisteredUsers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USERS);
    if (raw) {
      let parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Ensure admin user exists in list even if previously cached
        const adminIdx = parsed.findIndex(
          (u) => u.username === "admin" || u.email === "admin@treadme.com"
        );
        if (adminIdx === -1) {
          parsed.unshift(DEFAULT_USERS[0]);
          localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(parsed));
        } else if (parsed[adminIdx].role !== "admin") {
          parsed[adminIdx].role = "admin";
          localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(parsed));
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error("Error reading registered users from localStorage:", err);
  }

  // Initialize with default users if empty
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(DEFAULT_USERS));
  } catch (e) {}
  return DEFAULT_USERS;
}

/**
 * Register a new user into localStorage
 */
export function registerUser({ fullName, email, password }) {
  const users = getRegisteredUsers();
  const normalizedEmail = email.trim().toLowerCase();
  const derivedUsername = normalizedEmail.includes("@")
    ? normalizedEmail.split("@")[0]
    : normalizedEmail;

  // Check if already exists
  const existing = users.find(
    (u) =>
      u.email.toLowerCase() === normalizedEmail ||
      (u.username && u.username.toLowerCase() === derivedUsername)
  );

  if (existing) {
    return {
      success: false,
      message: "Email atau username ini sudah terdaftar. Silakan langsung masuk.",
    };
  }

  const newUser = {
    fullName: fullName.trim(),
    email: normalizedEmail,
    username: derivedUsername,
    password: password,
    createdAt: new Date().toISOString(),
  };

  const updatedUsers = [...users, newUser];
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(updatedUsers));
  } catch (err) {
    console.error("Error saving new user:", err);
  }

  return {
    success: true,
    user: newUser,
  };
}

/**
 * Perbarui data user (Panel Admin → Pengguna: ubah status). Tampil langsung, lalu disimpan ke server.
 */
export function updateRegisteredUser(username, patch) {
  const users = getRegisteredUsers().map((u) =>
    u.username === username ? { ...u, ...patch } : u
  );
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  } catch (e) {}
  if (patch.status) adminAccountRequest(`/${encodeURIComponent(username)}`, "PATCH", { status: patch.status });
  return users;
}

/**
 * Hapus user (Panel Admin → Pengguna). Tampil langsung, lalu disimpan ke server.
 */
export function deleteRegisteredUser(username) {
  const users = getRegisteredUsers().filter((u) => u.username !== username);
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  } catch (e) {}
  adminAccountRequest(`/${encodeURIComponent(username)}`, "DELETE");
  return users;
}

/**
 * Attempt to find a user by username or email
 */
export function findUserByLoginIdentifier(identifier) {
  if (!identifier) return null;
  const clean = identifier.trim().toLowerCase();
  const users = getRegisteredUsers();

  return (
    users.find(
      (u) =>
        u.email.toLowerCase() === clean ||
        (u.username && u.username.toLowerCase() === clean)
    ) || null
  );
}

// Sesi login disimpan di sessionStorage (terpisah per tab), sehingga dua akun
// bisa login bersamaan di dua tab tanpa saling menimpa. Data lain (akun,
// penawaran, chat, transaksi) tetap di localStorage agar tersinkron antar tab.
function getSessionStore() {
  try {
    return window.sessionStorage;
  } catch (e) {
    return null;
  }
}

// Bersihkan sesi lama yang dulu disimpan di localStorage (dipakai bersama semua tab)
try {
  localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
} catch (e) {}

/**
 * Save current active logged in session (khusus tab ini)
 */
export function setCurrentSession(user) {
  const store = getSessionStore();
  if (!store) return;
  try {
    if (user) {
      store.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(user));
    } else {
      store.removeItem(STORAGE_KEY_CURRENT_USER);
    }
  } catch (err) {}
}

/**
 * Get currently logged-in user di tab ini (if any)
 */
export function getCurrentSession() {
  const store = getSessionStore();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY_CURRENT_USER);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
}

/**
 * Clear session (logout) di tab ini
 */
export function clearCurrentSession() {
  const store = getSessionStore();
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY_CURRENT_USER);
  } catch (e) {}
}

/**
 * Update the active user's public profile and keep the registered account in sync.
 */
export function updateCurrentUser(updates) {
  const currentUser = getCurrentSession();
  if (!currentUser) return null;

  const updatedUser = {
    ...currentUser,
    ...updates,
  };

  setCurrentSession(updatedUser);
  syncProfileToBackend(currentUser.token, updates);

  try {
    const users = getRegisteredUsers();
    const updatedUsers = users.map((user) => {
      const sameEmail =
        user.email &&
        currentUser.email &&
        user.email.toLowerCase() === currentUser.email.toLowerCase();
      const sameUsername =
        user.username &&
        currentUser.username &&
        user.username.toLowerCase() === currentUser.username.toLowerCase();

      return sameEmail || sameUsername ? { ...user, ...updates } : user;
    });

    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(updatedUsers));
  } catch (err) {
    console.error("Error updating user profile:", err);
  }

  return updatedUser;
}


// ─────────────────────────────────────────────────────────────────────────────
// Backend
// ─────────────────────────────────────────────────────────────────────────────

const PLACEHOLDER_EMAIL = "@pengguna.trademe.local"; // akun yang didaftarkan dengan username saja

/** Ubah data user dari backend ke bentuk yang dipakai seluruh frontend */
function toFrontendUser(d, token) {
  const email = d.email && !d.email.endsWith(PLACEHOLDER_EMAIL) ? d.email : d.username;
  return {
    id: d.id ?? d.user_id,
    username: d.username,
    fullName: d.nama,
    email,
    role: d.role === "admin" ? "admin" : "user",
    status: d.status || "Aktif",
    phone: d.no_hp || "",
    location: d.alamat || "",
    profilePhoto: assetUrl(d.foto_profil),
    createdAt: d.tanggal_daftar || undefined,
    ...(token ? { token } : {}),
  };
}

/** Simpan/perbarui akun di daftar lokal (tanpa password & token) untuk fitur yang masih lokal */
function cacheRegisteredUser(user) {
  const { token, password, ...publicData } = user;
  const users = getRegisteredUsers();
  const idx = users.findIndex((u) => u.username === user.username);
  const next = idx === -1 ? [...users, publicData] : users.map((u, i) => (i === idx ? { ...u, ...publicData } : u));
  try {
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(next));
  } catch (e) {}
}

/** Login lokal (cadangan saat backend mati) — logika lama halaman login */
function loginLocal(identifier, password) {
  const user = findUserByLoginIdentifier(identifier);
  if (!user) return { ok: false, error: "not_found" };
  const valid =
    user.password === password ||
    (user.role === "admin" && (password === "admin123" || password === "password123"));
  if (!valid) return { ok: false, error: "wrong_password" };
  if (user.status === "Nonaktif") return { ok: false, error: "inactive" };
  return { ok: true, user };
}

/**
 * Login dengan username atau email.
 * Hasil: { ok: true, user } atau { ok: false, error: "not_found" | "wrong_password" | "inactive" | "server" }
 */
export async function loginAccount(identifier, password) {
  let res;
  try {
    res = await apiRequest("/api/auth/login", { method: "POST", body: { email: identifier, password } });
  } catch (e) {
    console.warn("Backend tidak bisa dihubungi, memakai akun lokal.", e);
    return loginLocal(identifier, password);
  }
  if (res.ok) {
    const user = toFrontendUser(res.data.data, res.data.access_token);
    cacheRegisteredUser(user);
    return { ok: true, user };
  }
  if (res.data.code === "not_found") return { ok: false, error: "not_found" };
  if (res.data.code === "inactive") return { ok: false, error: "inactive" };
  if (res.status === 401) return { ok: false, error: "wrong_password" };
  return { ok: false, error: "server", message: res.data.message };
}

/**
 * Daftar akun. `email` boleh berisi email atau username (sama seperti form daftar).
 * Hasil sama dengan registerUser: { success, user } atau { success: false, message }
 */
export async function registerAccount({ fullName, email, password }) {
  const clean = email.trim().toLowerCase();
  const body = clean.includes("@")
    ? { nama: fullName.trim(), email: clean, password }
    : { nama: fullName.trim(), username: clean, password };
  let res;
  try {
    res = await apiRequest("/api/auth/register", { method: "POST", body });
  } catch (e) {
    console.warn("Backend tidak bisa dihubungi, mendaftarkan akun secara lokal.", e);
    return registerUser({ fullName, email, password });
  }
  if (!res.ok) {
    return { success: false, message: res.data.message || "Pendaftaran gagal. Coba lagi." };
  }
  const user = toFrontendUser({ ...res.data.data, status: "Aktif" });
  cacheRegisteredUser({ ...user, createdAt: new Date().toISOString() });
  return { success: true, user };
}

/** Kirim perubahan profil ke backend (dipanggil updateCurrentUser, tidak menghambat UI) */
async function syncProfileToBackend(token, updates) {
  if (!token) return;
  try {
    const body = {};
    if ("fullName" in updates) body.nama = updates.fullName;
    if ("phone" in updates) body.no_hp = updates.phone || null;
    if ("location" in updates) body.alamat = updates.location || null;
    if ("profilePhoto" in updates && !updates.profilePhoto) body.foto_profil = null;
    if (Object.keys(body).length) {
      await apiRequest("/api/profile", { method: "PUT", body, token });
    }
    // Foto baru (data URL dari form) diunggah sebagai file
    if (typeof updates.profilePhoto === "string" && updates.profilePhoto.startsWith("data:")) {
      const blob = await (await fetch(updates.profilePhoto)).blob();
      const form = new FormData();
      form.append("foto", blob, blob.type === "image/png" ? "foto.png" : "foto.jpg");
      const res = await apiRequest("/api/profile/photo", { method: "POST", body: form, token });
      const url = res.ok && res.data.data?.foto_profil;
      if (url) {
        const current = getCurrentSession();
        if (current) setCurrentSession({ ...current, profilePhoto: assetUrl(url) });
      }
    }
  } catch (e) {
    console.warn("Gagal menyimpan profil ke backend; perubahan tetap tersimpan di perangkat ini.", e);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Panel Admin → Pengguna (/api/admin/accounts)
// ─────────────────────────────────────────────────────────────────────────────

/** Kirim aksi admin; bila server menolak, beri tahu lalu muat ulang daftar dari server */
async function adminAccountRequest(path, method, body) {
  const token = getCurrentSession()?.token;
  if (!token) return null;
  try {
    const res = await apiRequest(`/api/admin/accounts${path}`, { method, body, token });
    if (!res.ok) {
      alert(`Perubahan gagal disimpan ke server: ${res.data.message || "ditolak"}`);
      syncRegisteredUsers();
    }
    return res;
  } catch (e) {
    return null; // server mati: perubahan hanya di perangkat ini
  }
}

/** Isi daftar akun lokal dari server (hanya untuk admin; dipanggil berkala oleh App) */
export async function syncRegisteredUsers() {
  const user = getCurrentSession();
  if (!user?.token || user.role !== "admin") return false;
  try {
    const res = await apiRequest("/api/admin/accounts", { token: user.token });
    if (!res.ok) return false;
    const next = res.data.data.map((u) => ({
      ...u,
      email: u.email && !u.email.endsWith(PLACEHOLDER_EMAIL) ? u.email : u.username,
      profilePhoto: assetUrl(u.profilePhoto),
    }));
    if (JSON.stringify(next) !== localStorage.getItem(STORAGE_KEY_USERS)) {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(next));
    }
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Lupa password (tanpa email): catat permintaan agar admin mengatur ulang password lewat Panel Admin.
 * Hasil: { ok, message }
 */
export async function requestPasswordReset(identifier) {
  try {
    const res = await apiRequest("/api/auth/request-reset", { method: "POST", body: { identifier } });
    return { ok: res.ok, message: res.data.message };
  } catch (e) {
    return { ok: false, message: "Server tidak bisa dihubungi. Coba lagi nanti." };
  }
}

/** Atur ulang password akun oleh admin. Hasil: { ok, message } */
export async function resetUserPassword(username, password) {
  const token = getCurrentSession()?.token;
  if (!token) return { ok: false, message: "Masuk ulang sebagai admin untuk mengatur ulang password." };
  try {
    const res = await apiRequest(`/api/admin/accounts/${encodeURIComponent(username)}/password`, {
      method: "POST",
      body: { password },
      token,
    });
    return { ok: res.ok, message: res.data.message };
  } catch (e) {
    return { ok: false, message: "Server tidak bisa dihubungi. Coba lagi nanti." };
  }
}
