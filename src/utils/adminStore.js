// src/utils/adminStore.js
// Data yang dikelola Panel Admin.
// - Barang (trademe_admin_items): sumber data di backend (/api/items); localStorage dipakai
//   sebagai cache agar semua halaman tetap bisa membaca secara sinkron. Lihat syncAdminItems.
// - Transaksi, sengketa, yayasan, pengajuan penerima, lelang: masih localStorage.

import { apiRequest, assetUrl, serverPath } from "./api";
import { getCurrentSession } from "./auth";
import { createServerSync } from "./serverSync";
import { syncOffers } from "./negotiation";

export const STORE_EVENT = "treadme-store-change";

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Bungkus koleksi lokal agar tersimpan di server tanpa mengubah cara pakainya:
 * all()/add()/update() tetap sinkron & mengembalikan record seperti biasa (lihat serverSync.js).
 */
function createServerCollection(base, options) {
  const server = createServerSync({ ...options, read: base.all, write: base.save });
  return {
    ...base,
    sync: server.sync,
    add(data) {
      const record = base.add(server.markPending(data));
      server.push(record);
      return record;
    },
    update(id, patch) {
      const record = base.update(id, server.markPending(patch));
      if (record) server.push(record);
      return record;
    },
    remove(id) {
      base.remove(id);
      server.remove(id);
    },
  };
}

function createCollection(key, prefix, initialData = []) {
  const all = () => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];

      // Tambahkan seed satu kali, termasuk untuk browser yang sudah memiliki
      // data sebelum seed diperkenalkan. Setelah itu data tetap dikelola admin.
      const seedKey = `${key}_seed_v2`;
      if (initialData.length > 0 && localStorage.getItem(seedKey) !== "done") {
        const initialById = new Map(initialData.map((item) => [item.id, item]));
        const existingIds = new Set(parsed.map((item) => item.id));
        const migrated = parsed.map((item) => ({ ...initialById.get(item.id), ...item }));
        const seeded = [...migrated, ...initialData.filter((item) => !existingIds.has(item.id))];
        localStorage.setItem(key, JSON.stringify(seeded));
        localStorage.setItem(seedKey, "done");
        return seeded;
      }

      return parsed;
    } catch (e) {
      return [];
    }
  };

  const save = (list) => {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {}
    try {
      window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: { key } }));
    } catch (e) {}
  };

  const add = (data) => {
    const now = new Date().toISOString();
    const record = { id: makeId(prefix), createdAt: now, updatedAt: now, ...data };
    save([record, ...all()]);
    return record;
  };

  const update = (id, patch) => {
    let updated = null;
    save(
      all().map((r) => {
        if (r.id !== id) return r;
        updated = { ...r, ...patch, updatedAt: new Date().toISOString() };
        return updated;
      })
    );
    return updated;
  };

  const remove = (id) => save(all().filter((r) => r.id !== id));

  return { key, all, save, add, update, remove };
}

/**
 * Transaksi pembelian.
 * { itemId, itemTitle, itemImage, category, buyerId, buyerName, sellerName,
 *   amount, serviceFee, total, paymentMethod, deliveryMethod, meetingTime, notes,
 *   status: "Menunggu Pembayaran" | "Menunggu COD" | "Dibayar" | "Dikirim" | "Selesai" | "Dibatalkan" | "Dana Dikembalikan" }
 */
export const transactions = createServerCollection(createCollection("treadme_transactions", "TRX"), {
  endpoint: "/api/orders",
  imageFields: ["itemImage", "offeredImage"],
  // Record yang memang terlihat oleh user ini di server (selain itu milik sesi lain di browser yang sama)
  isMine: (t, user) =>
    user.role === "admin" || t.buyerId === user.username || t.sellerId === user.username || t.sellerName === user.fullName,
});

/**
 * Sengketa transaksi.
 * { transactionId, itemTitle, buyerName, sellerName, amount, reporter, reason,
 *   status: "Terbuka" | "Ditinjau" | "Selesai", resolution, adminNote }
 */
export const disputes = createCollection("treadme_disputes", "SKT");

/**
 * Yayasan mitra penerima donasi.
 * { name, location, contact, description, needs, status: "Aktif" | "Nonaktif" }
 */
export const FOUNDATION_SEED = [
  {
    id: "YYS-001",
    name: "Yayasan Kasih Anak",
    needs: "Buku pelajaran, seragam sekolah, mainan edukatif",
    location: "Gubeng, Surabaya",
    image: "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=800&q=80",
    status: "Aktif",
  },
  {
    id: "YYS-002",
    name: "Panti Asuhan Harapan",
    needs: "Peralatan dapur, selimut, pakaian layak pakai",
    location: "Wonokromo, Surabaya",
    image: "https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=800&q=80",
    status: "Aktif",
  },
  {
    id: "YYS-003",
    name: "Rumah Singgah Mandiri",
    needs: "Furnitur bekas, elektronik fungsional, bahan bangunan",
    location: "Rungkut, Surabaya",
    image: "https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?auto=format&fit=crop&w=800&q=80",
    status: "Aktif",
  },
];

export const foundations = createServerCollection(createCollection("treadme_foundations", "YYS", FOUNDATION_SEED), {
  endpoint: "/api/foundations",
  isMine: () => true, // semua yayasan terlihat oleh semua pengguna; server jadi acuan
});

/**
 * Pengajuan menjadi penerima donasi (dari form AjukanPenerima).
 * { tipe_penerima, nama_lembaga, lokasi, alasan_kebutuhan, dokumen: [nama file],
 *   applicantId, applicantName, status: "Menunggu" | "Disetujui" | "Ditolak", adminNote }
 */
export const RECIPIENT_APPLICATION_SEED = [
  {
    id: "PNR-001",
    tipe_penerima: "perorangan",
    applicantName: "Siti Aminah",
    nama_penerima: "Siti Aminah",
    alasan_kebutuhan: "Buku, meja belajar, pakaian anak",
    lokasi: "Sukolilo, Surabaya",
    image: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80",
    status: "Disetujui",
  },
  {
    id: "PNR-002",
    tipe_penerima: "perorangan",
    applicantName: "Pak Hasan",
    nama_penerima: "Pak Hasan",
    alasan_kebutuhan: "Peralatan rumah tangga",
    lokasi: "Rungkut, Surabaya",
    image: "https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?auto=format&fit=crop&w=800&q=80",
    status: "Disetujui",
  },
  {
    id: "PNR-003",
    tipe_penerima: "perorangan",
    applicantName: "Keluarga Ibu Ratna",
    nama_penerima: "Keluarga Ibu Ratna",
    alasan_kebutuhan: "Furnitur dan elektronik",
    lokasi: "Tegalsari, Surabaya",
    image: "https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=800&q=80",
    status: "Disetujui",
  },
];

export const recipientApplications = createServerCollection(
  createCollection("treadme_recipient_applications", "PNR", RECIPIENT_APPLICATION_SEED),
  {
    endpoint: "/api/recipient-applications",
    // Pengguna melihat pengajuannya sendiri + yang disetujui (tampil di halaman Donasi)
    isMine: (a, user) => user.role === "admin" || a.applicantId === user.username || a.status === "Disetujui",
  }
);

/**
 * Penawaran lelang dari pengguna.
 * { itemId, itemTitle, itemImage, bidderId, bidderName, amount }
 */
export const auctionBids = createServerCollection(createCollection("treadme_auction_bids", "BID"), {
  endpoint: "/api/auction-bids",
  imageFields: ["itemImage"],
  isMine: () => true, // riwayat tawaran tampil untuk semua pengguna; server jadi acuan
});

/**
 * Hasil lelang yang sudah ditetapkan admin.
 * { itemId, itemTitle, winnerId, winnerName, amount, bidId, transactionId,
 *   status: "Pemenang Ditetapkan" | "Ditutup Tanpa Pemenang" }
 */
export const auctionResults = createServerCollection(createCollection("treadme_auction_results", "LLG"), {
  endpoint: "/api/auction-results",
  isMine: () => true,
});

/**
 * Pengajuan tukar barang (lihat utils/swap.js).
 * { itemId, itemTitle, itemImage, ownerId, ownerName, requesterId, requesterName,
 *   offeredName, offeredCondition, offeredDescription, offeredImage, meetingLocation, message,
 *   status: "Menunggu" | "Diterima" | "Ditolak", transactionId }
 */
export const swaps = createServerCollection(createCollection("treadme_swaps", "TKR"), {
  endpoint: "/api/swaps",
  imageFields: ["itemImage", "offeredImage"],
  isMine: (s, user) => user.role === "admin" || s.ownerId === user.username || s.requesterId === user.username,
});

export const ALL_STORE_KEYS = [
  transactions.key,
  disputes.key,
  foundations.key,
  recipientApplications.key,
  auctionBids.key,
  auctionResults.key,
  swaps.key,
];

// ─── Barang yang dikurasi admin (tab Barang) ────────────────────────────────
export const ADMIN_ITEMS_KEY = "trademe_admin_items";

// Data awal tab Barang bila belum ada data tersimpan
export const ADMIN_ITEMS_SEED = [
  {
    id: 1,
    barang: "Meja Belajar Kayu",
    pemilik: "Nadia Rahma",
    jenis: "Donasi",
    kurasi: "Menunggu",
    kondisi: "Kondisi baik",
    image: "/ImageMejaBelajarKayu.png",
    catatan: "Perlu cek kelengkapan baut dan kebersihan kayu.",
  },
  {
    id: 2,
    barang: "Kamera Analog",
    pemilik: "Rian Putra",
    jenis: "Lelang",
    kurasi: "Ditinjau",
    kondisi: "Fungsi normal, mulus",
    image: "/images/hero-antique.jpg",
    catatan: "Shutter speed dan aperture bekerja dengan baik.",
  },
  {
    id: 3,
    barang: "Sepeda Lipat",
    pemilik: "Budi Santoso",
    jenis: "Jual",
    kurasi: "Dilaporkan",
    kondisi: "Cat orisinal, siap pakai",
    image: "/images/vintage-bike.jpg",
    catatan: "Laporan terkait foto kurang jelas dari sudut belakang.",
  },
];

export function getAdminItems() {
  try {
    const raw = localStorage.getItem(ADMIN_ITEMS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return ADMIN_ITEMS_SEED;
}

/** Simpan daftar barang (tanpa memicu event, dipakai oleh PanelAdminBarang) */
export function saveAdminItems(list) {
  try {
    localStorage.setItem(ADMIN_ITEMS_KEY, JSON.stringify(list));
  } catch (e) {}
}

function notifyItemsChanged() {
  try {
    window.dispatchEvent(new CustomEvent(STORE_EVENT, { detail: { key: ADMIN_ITEMS_KEY } }));
  } catch (e) {}
}

/** Barang dari server → bentuk frontend (foto server jadi URL lengkap) */
function fromServer(item) {
  return { ...item, image: assetUrl(item.image) };
}

/** Bentuk frontend → body untuk server (URL foto server dikembalikan ke path) */
function toServer(data) {
  const body = { ...data };
  delete body.id;
  delete body.createdAt;
  if ("image" in body) body.image = serverPath(body.image);
  return body;
}

/** Ganti/ tambah satu barang di cache */
function upsertCached(item) {
  const list = getAdminItems();
  const exists = list.some((i) => i.id === item.id);
  saveAdminItems(exists ? list.map((i) => (i.id === item.id ? item : i)) : [item, ...list]);
  notifyItemsChanged();
}

/** Ambil semua barang dari server ke cache. Mengembalikan false bila server tidak bisa dihubungi. */
export async function syncAdminItems() {
  try {
    const res = await apiRequest("/api/items");
    if (!res.ok) return false;
    const next = res.data.data.map(fromServer);
    if (JSON.stringify(next) !== JSON.stringify(getAdminItems())) {
      saveAdminItems(next);
      notifyItemsChanged();
    }
    return true;
  } catch (e) {
    return false;
  }
}

/** Error dari server (validasi/izin) — beda dengan server mati */
class ServerError extends Error {}

async function callServer(path, options) {
  const res = await apiRequest(path, options); // melempar TypeError bila server mati
  if (!res.ok) throw new ServerError(res.data.message || "Permintaan ditolak server");
  return res.data;
}

const isOffline = (err) => !(err instanceof ServerError);

/** Simpan lokal saja (dipakai saat server tidak bisa dihubungi) */
function addAdminItemLocal(data) {
  const list = getAdminItems();
  const id = list.length ? Math.max(...list.map((i) => Number(i.id) || 0)) + 1 : 1;
  const item = { kurasi: "Menunggu", catatan: "", createdAt: new Date().toISOString(), ...data, id };
  saveAdminItems([item, ...list]);
  notifyItemsChanged();
  return item;
}

/**
 * Unggah barang oleh pengguna (halaman Unggah Barang & Unggah Donasi) → antrean kurasi admin.
 * Melempar Error bila server menolak; jatuh ke penyimpanan lokal bila server mati.
 */
export async function addAdminItem(data) {
  const token = getCurrentSession()?.token;
  if (!token) return addAdminItemLocal(data);
  try {
    const { data: saved } = await callServer("/api/items", { method: "POST", body: toServer(data), token });
    const item = fromServer(saved);
    upsertCached(item);
    return item;
  } catch (err) {
    if (isOffline(err)) return addAdminItemLocal(data);
    throw err;
  }
}

// ── Aksi Panel Admin → Barang ────────────────────────────────────────────────
// Mengembalikan barang versi server; bila server mati mengembalikan null (perubahan lokal tetap dipakai).

export async function adminCreateItem(data) {
  const token = getCurrentSession()?.token;
  if (!token) return null;
  try {
    const { data: saved } = await callServer("/api/admin/items", { method: "POST", body: toServer(data), token });
    return fromServer(saved);
  } catch (err) {
    if (isOffline(err)) return null;
    throw err;
  }
}

export async function adminUpdateItem(id, patch) {
  const token = getCurrentSession()?.token;
  if (!token) return null;
  try {
    const { data: saved } = await callServer(`/api/admin/items/${id}`, { method: "PUT", body: toServer(patch), token });
    return fromServer(saved);
  } catch (err) {
    if (isOffline(err)) return null;
    throw err;
  }
}

export async function adminDeleteItem(id) {
  const token = getCurrentSession()?.token;
  if (!token) return;
  try {
    await callServer(`/api/admin/items/${id}`, { method: "DELETE", token });
  } catch (err) {
    if (!isOffline(err)) throw err;
  }
}

// ==========================================
// BARANG UNGGAHAN USER → PRODUK DI HOME
// ==========================================

const priceRangeOf = (price) =>
  !price ? "Semua" : price < 250000 ? "< Rp250.000" : price <= 500000 ? "Rp250.000 - Rp500.000" : "> Rp500.000";

/**
 * Barang unggahan (Jual/Tukar/Lelang) yang sudah disetujui admin, dalam bentuk
 * yang sama dengan produk bawaan di TradeMeHome. Lelang memakai harga awal dari
 * pengunggah; kelipatan/waktu berakhir dipakai bila admin pernah mengisinya.
 * ID diberi awalan "upl-" agar tidak bentrok dengan ID produk bawaan.
 */
export function getPublishedProducts() {
  return [...getAdminItems()]
    // Barang unggahan terbaru dulu, lalu barang bawaan (kode 1..6) sesuai urutan lama
    .sort((a, b) => (a.kode ? 1 : 0) - (b.kode ? 1 : 0) || (a.kode || 0) - (b.kode || 0))
    .filter(
      (i) =>
        i.kurasi === "Disetujui" &&
        ["Jual", "Tukar", "Lelang"].includes(i.jenis)
    )
    .map((i) => {
      const isTukar = i.jenis === "Tukar";
      const isLelang = i.jenis === "Lelang";
      const price = isTukar ? 0 : Number(isLelang ? i.lelang?.startPrice || i.harga : i.harga) || 0;
      const rp = `Rp${price.toLocaleString("id-ID")}`;
      return {
        id: i.kode ? Number(i.kode) : `upl-${i.id}`,
        title: i.barang,
        category: i.jenis,
        price,
        priceText: isTukar ? (i.harga ? `Ditukar dengan ${i.harga}` : "Terbuka untuk ditukar") : isLelang ? `Mulai ${rp}` : rp,
        isExchange: isTukar,
        location: i.lokasi || "",
        condition: i.kondisi || "",
        image: i.image,
        catType: i.kategori || "",
        priceRange: priceRangeOf(price),
        description: i.deskripsi || "",
        ...(i.jenis === "Jual" && i.nego ? { status: "Membuka Penawaran" } : {}),
        ...(isLelang ? { startPrice: price, increment: i.lelang?.increment, endsAt: i.lelang?.endsAt } : {}),
        // Tanpa pemilikId (unggahan tamu) → getSellerOf jatuh ke penjual default
        sellerId: i.pemilikId || undefined,
        sellerName: i.pemilikId ? i.pemilik : undefined,
      };
    });
}

/** Ambil ulang semua data yang sudah tersambung ke backend (dipanggil berkala oleh App) */
export function syncFromServer() {
  return Promise.all([
    syncAdminItems(),
    transactions.sync(),
    syncOffers(),
    swaps.sync(),
    foundations.sync(),
    recipientApplications.sync(),
    auctionBids.sync(),
    auctionResults.sync(),
  ]);
}
