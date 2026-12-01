// src/utils/chat.js
// Storage helper untuk fitur chat TradeMe (percakapan pembeli <-> penjual per barang)

import { useEffect, useState } from "react";
import { DEFAULT_USERS, getCurrentSession } from "./auth";
import { apiRequest, assetUrl, serverPath } from "./api";
import { getSwapsFor } from "./swap";
import { getOffers } from "./negotiation";

const STORAGE_KEY = "treadme_conversations";
export const CHAT_STORAGE_KEY = STORAGE_KEY;

// Penjual default bila data barang belum punya info penjual
// (konsisten dengan logika isSeller di DetailCard: admin / budi)
const DEFAULT_SELLER = DEFAULT_USERS.find((u) => u.username === "budi") || {
  username: "budi",
  fullName: "Budi Santoso",
};

/** Info penjual sebuah barang */
export function getSellerOf(product) {
  return {
    id: product?.sellerId || DEFAULT_SELLER.username,
    name: product?.sellerName || DEFAULT_SELLER.fullName,
  };
}

/** Apakah user adalah pihak penjual (admin atau pemilik barang) */
export function isSellerUser(user, product) {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.username === getSellerOf(product).id;
}

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveAll(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
}

export function conversationId(itemId, buyerId) {
  return `${itemId}__${buyerId}`;
}

function productSnapshot(product) {
  return {
    id: product.id,
    title: product.title,
    price: product.price,
    priceText: product.priceText,
    image: product.image,
    status: product.status,
    category: product.category,
    location: product.location,
  };
}

/** Semua percakapan di mana user terlibat (admin melihat semua), terbaru dulu */
export function getConversationsForUser(user) {
  if (!user) return [];
  return readAll()
    .filter(
      (c) =>
        user.role === "admin" ||
        c.buyerId === user.username ||
        c.sellerId === user.username
    )
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export function getConversation(id) {
  return readAll().find((c) => c.id === id) || null;
}

/** Ambil percakapan buyer untuk barang tertentu, buat baru bila belum ada */
export function ensureConversation(product, buyer) {
  const list = readAll();
  const id = conversationId(product.id, buyer.username);
  const existing = list.find((c) => c.id === id);
  if (existing) {
    // Perbarui snapshot barang agar harga/status terbaru ikut tersimpan
    existing.product = { ...existing.product, ...productSnapshot(product) };
    existing._pendingMeta = true;
    saveAll(list);
    pushConversation(existing.id);
    return existing;
  }

  const seller = getSellerOf(product);
  const now = new Date().toISOString();
  const conv = {
    id,
    itemId: product.id,
    product: productSnapshot(product),
    buyerId: buyer.username,
    buyerName: buyer.fullName || buyer.username,
    sellerId: seller.id,
    sellerName: seller.name,
    messages: [],
    lastRead: {},
    createdAt: now,
    updatedAt: now,
    _pendingMeta: true,
  };
  list.push(conv);
  saveAll(list);
  pushConversation(conv.id);
  return conv;
}

/** Kirim pesan teks ke percakapan */
export function sendMessage(convId, sender, text) {
  const clean = String(text || "").trim();
  if (!clean) return null;
  const list = readAll();
  const conv = list.find((c) => c.id === convId);
  if (!conv) return null;

  const now = new Date().toISOString();
  const msg = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    senderId: sender.username,
    senderName: sender.fullName || sender.username,
    text: clean,
    time: now,
    _pending: true,
  };
  conv.messages = [...(conv.messages || []), msg];
  conv.updatedAt = now;
  conv.lastRead = { ...(conv.lastRead || {}), [sender.username]: now };
  saveAll(list);
  pushMessage(convId, msg);
  return msg;
}

/** Tandai percakapan sudah dibaca oleh user */
export function markConversationRead(convId, username) {
  const list = readAll();
  const conv = list.find((c) => c.id === convId);
  if (!conv) return;
  const time = new Date().toISOString();
  conv.lastRead = { ...(conv.lastRead || {}), [username]: time };
  saveAll(list);
  pushRead(convId, time);
}

/**
 * Jumlah aktivitas dari lawan bicara yang belum dibaca user:
 * pesan teks, aksi tukar (pengajuan, terima/tolak, usulan & persetujuan temu), dan aksi nego harga.
 */
export function countUnread(conv, username) {
  const last = conv.lastRead?.[username];
  const isNew = (time) => !last || new Date(time) > new Date(last);
  const otherActor = conv.buyerId === username ? "seller" : "buyer";

  const messages = (conv.messages || []).filter((m) => m.senderId !== username && isNew(m.time)).length;
  const swapEvents = getSwapsFor(conv.itemId, conv.buyerId)
    .flatMap((sw) => sw.events || [])
    .filter((e) => e.by !== username && isNew(e.time)).length;
  const offerEvents = getOffers()
    .filter((o) => String(o.itemId) === String(conv.itemId) && o.buyerId === conv.buyerId)
    .flatMap((o) => o.history || [])
    .filter((h) => h.actor === otherActor && isNew(h.time)).length;
  return messages + swapEvents + offerEvents;
}

/** Total aktivitas belum dibaca di semua percakapan user (untuk badge Chat di navbar) */
export function countUnreadAll(user) {
  if (!user) return 0;
  return getConversationsForUser(user).reduce((sum, c) => sum + countUnread(c, user.username), 0);
}

/** Hook badge Chat di navbar: dihitung ulang berkala & saat data berubah di tab lain */
export function useUnreadChatCount(user) {
  const [count, setCount] = useState(() => countUnreadAll(user));
  useEffect(() => {
    const refresh = () => setCount(countUnreadAll(user));
    refresh();
    const interval = setInterval(refresh, 2000);
    window.addEventListener("storage", refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", refresh);
    };
  }, [user]);
  return count;
}

// ─────────────────────────────────────────────────────────────────────────────
// Backend (/api/conversations). Data tetap dibaca/ditulis lokal; perubahan dikirim di
// belakang layar. Pesan & info percakapan yang belum terkirim ditandai _pending/_pendingMeta.
// ─────────────────────────────────────────────────────────────────────────────

const sessionToken = () => getCurrentSession()?.token;

async function send(path, body, method = "POST") {
  const token = sessionToken();
  if (!token) return null;
  try {
    return await apiRequest(path, { method, body, token });
  } catch (e) {
    return null; // server mati: dicoba lagi saat sinkron berikutnya
  }
}

/** Ubah satu percakapan lokal */
function patchLocal(convId, fn) {
  const list = readAll();
  const conv = list.find((c) => c.id === convId);
  if (!conv) return;
  fn(conv);
  saveAll(list);
}

async function pushConversation(convId) {
  const conv = readAll().find((c) => c.id === convId);
  if (!conv) return false;
  const { messages, _pendingMeta, ...meta } = conv;
  const res = await send(`/api/conversations/${encodeURIComponent(convId)}`, {
    ...meta,
    product: { ...meta.product, image: serverPath(meta.product?.image) },
  }, "PUT");
  if (res?.ok || (res && res.status === 403)) {
    patchLocal(convId, (c) => {
      delete c._pendingMeta;
    });
  }
  return !!res?.ok;
}

async function pushMessage(convId, msg) {
  const conv = readAll().find((c) => c.id === convId);
  if (conv?._pendingMeta && !(await pushConversation(convId))) return;
  const { _pending, ...body } = msg;
  const res = await send(`/api/conversations/${encodeURIComponent(convId)}/messages`, body);
  if (res && (res.ok || res.status < 500)) {
    patchLocal(convId, (c) => {
      const m = (c.messages || []).find((x) => x.id === msg.id);
      if (m) delete m._pending;
    });
  }
}

function pushRead(convId, time) {
  send(`/api/conversations/${encodeURIComponent(convId)}/read`, { time });
}

/** Ambil percakapan terbaru dari server lalu gabungkan dengan yang lokal (dipanggil berkala) */
export async function syncConversations() {
  const user = getCurrentSession();
  if (!user?.token) return false;
  const res = await send("/api/conversations", undefined, "GET");
  if (!res?.ok) return false;

  const local = readAll();
  const localById = new Map(local.map((c) => [c.id, c]));
  const serverIds = new Set();
  const merged = res.data.data.map((srv) => {
    serverIds.add(srv.id);
    const mine = localById.get(srv.id);
    const srvMsgIds = new Set(srv.messages.map((m) => m.id));
    const unsent = (mine?.messages || []).filter((m) => m._pending && !srvMsgIds.has(m.id));
    const lastRead = { ...srv.lastRead };
    Object.entries(mine?.lastRead || {}).forEach(([u, t]) => {
      if (!lastRead[u] || lastRead[u] < t) lastRead[u] = t;
    });
    return {
      ...srv,
      product: mine?._pendingMeta ? mine.product : { ...srv.product, image: assetUrl(srv.product?.image) },
      messages: [...srv.messages, ...unsent].sort((a, b) => new Date(a.time) - new Date(b.time)),
      lastRead,
      ...(mine?._pendingMeta ? { _pendingMeta: true } : {}),
    };
  });
  const isMine = (c) => user.role === "admin" || c.buyerId === user.username || c.sellerId === user.username;
  const kept = local.filter(
    (c) => !serverIds.has(c.id) && (c._pendingMeta || (c.messages || []).some((m) => m._pending) || !isMine(c))
  );
  const next = [...merged, ...kept];
  if (JSON.stringify(next) !== JSON.stringify(local)) saveAll(next);

  // Kirim ulang yang belum terkirim
  next.forEach((c) => {
    if (c._pendingMeta) pushConversation(c.id);
    (c.messages || []).filter((m) => m._pending).forEach((m) => pushMessage(c.id, m));
  });
  return true;
}
