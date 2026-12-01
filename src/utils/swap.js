// src/utils/swap.js
// Alur tukar barang:
//   pengajuan (Menunggu) → pemilik Terima/Tolak → penawar usul lokasi & waktu temu →
//   saling usul sampai salah satu "Setuju" → transaksi "Menunggu Pertemuan" → pemilik "Tukar Selesai".
// Status selesai/dibatalkan diambil dari transaksi, supaya aksi admin di tab Transaksi ikut terlihat di chat.
// Setiap aksi dicatat di swap.events ({ by, time }) untuk hitungan notifikasi chat.

import { swaps, transactions } from "./adminStore";

export const SWAP_MEETING_STATUS = "Menunggu Pertemuan";

const now = () => new Date().toISOString();
const find = (id) => swaps.all().find((s) => s.id === id) || null;
const withEvent = (swap, by, patch) => ({ ...patch, events: [...(swap.events || []), { by, time: now() }] });

/** Pengajuan tukar milik satu percakapan (barang + peminat) */
export function getSwapsFor(itemId, requesterId) {
  return swaps.all().filter((s) => String(s.itemId) === String(itemId) && s.requesterId === requesterId);
}

/** Transaksi milik sebuah pengajuan (atau null) */
export function getSwapTransaction(swap) {
  return swap?.transactionId ? transactions.all().find((t) => t.id === swap.transactionId) || null : null;
}

/** Usulan lokasi/waktu terakhir (atau null) */
export function latestProposal(swap) {
  const list = swap?.proposals || [];
  return list[list.length - 1] || null;
}

/** Buat pengajuan baru. Null bila mengajukan ke barang sendiri atau masih ada pengajuan aktif. */
export function createSwap(data) {
  if (!data.requesterId || data.requesterId === data.ownerId) return null;
  const active = getSwapsFor(data.itemId, data.requesterId).some(
    (s) => s.status === "Menunggu" || (s.status === "Diterima" && !s.transactionId)
  );
  if (active) return null;
  return swaps.add({
    ...data,
    status: "Menunggu",
    proposals: [],
    transactionId: null,
    events: [{ by: data.requesterId, time: now() }],
  });
}

/** Pemilik menerima pengajuan; pengajuan lain yang masih menunggu untuk barang yang sama ditolak otomatis. */
export function acceptSwap(swapId) {
  const swap = find(swapId);
  if (!swap || swap.status !== "Menunggu") return null;
  const accepted = swaps.update(swap.id, withEvent(swap, swap.ownerId, { status: "Diterima" }));
  swaps
    .all()
    .filter((s) => s.id !== swap.id && String(s.itemId) === String(swap.itemId) && s.status === "Menunggu")
    .forEach((s) => swaps.update(s.id, withEvent(s, s.ownerId, { status: "Ditolak", autoRejected: true })));
  return accepted;
}

export function rejectSwap(swapId) {
  const swap = find(swapId);
  if (!swap || swap.status !== "Menunggu") return null;
  return swaps.update(swap.id, withEvent(swap, swap.ownerId, { status: "Ditolak" }));
}

/**
 * Usulkan lokasi & waktu temu. Penawar mengusulkan pertama; setelah itu hanya pihak yang
 * menerima usulan terakhir yang boleh mengusulkan lagi (bergantian).
 */
export function proposeMeeting(swapId, userId, location, time, coords = null) {
  const swap = find(swapId);
  if (!swap || swap.status !== "Diterima" || swap.transactionId) return null;
  if (![swap.ownerId, swap.requesterId].includes(userId)) return null;
  const clean = String(location || "").trim();
  if (!clean || !time || new Date(time) <= new Date()) return null;
  const last = latestProposal(swap);
  if (!last && userId !== swap.requesterId) return null;
  if (last && last.by === userId) return null;
  const proposal = { by: userId, location: clean, coords, time: new Date(time).toISOString(), at: now() };
  return swaps.update(swap.id, withEvent(swap, userId, { proposals: [...(swap.proposals || []), proposal] }));
}

/** Setujui usulan terakhir dari pihak lawan → buat transaksi "Menunggu Pertemuan" */
export function agreeMeeting(swapId, userId) {
  const swap = find(swapId);
  const last = latestProposal(swap);
  if (!swap || swap.status !== "Diterima" || swap.transactionId || !last || last.by === userId) return null;
  if (![swap.ownerId, swap.requesterId].includes(userId)) return null;

  const trx = transactions.add({
    itemId: swap.itemId,
    itemTitle: swap.itemTitle,
    itemImage: swap.itemImage || "",
    category: "Tukar",
    buyerId: swap.requesterId,
    buyerName: swap.requesterName,
    sellerId: swap.ownerId,
    sellerName: swap.ownerName,
    amount: 0,
    serviceFee: 0,
    total: 0,
    paymentMethod: "Tanpa pembayaran (tukar barang)",
    deliveryMethod: "COD / Bertemu langsung",
    meetingLocation: last.location,
    meetingCoords: last.coords || null,
    meetingTime: last.time,
    notes: `Ditukar dengan: ${swap.offeredName} (${swap.offeredCondition})`,
    swapId: swap.id,
    offeredName: swap.offeredName,
    offeredImage: swap.offeredImage || "",
    status: SWAP_MEETING_STATUS,
  });
  return swaps.update(swap.id, withEvent(swap, userId, { transactionId: trx.id, meetingAgreedAt: now() }));
}

/** Pemilik menandai tukar selesai setelah bertemu */
export function completeSwap(swapId) {
  const swap = find(swapId);
  const trx = getSwapTransaction(swap);
  if (!trx || trx.status !== SWAP_MEETING_STATUS) return null;
  swaps.update(swap.id, withEvent(swap, swap.ownerId, {}));
  return transactions.update(trx.id, { status: "Selesai", swapCompletedAt: now() });
}
