// src/utils/negotiation.js
// Nego / tawar-menawar TradeMe. Data dibaca & ditulis lokal (sinkron, dipakai chat & detail
// barang), lalu dikirim ke backend (/api/offers) di belakang layar lewat serverSync.

import { createServerSync } from "./serverSync";

const STORAGE_KEY = "treadme_offers";

/** Ambil semua penawaran dari localStorage */
export function getOffers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

/**
 * Status yang boleh diubah oleh tiap aksi. Dipakai untuk mencegah tabrakan
 * antar tab, mis. penjual klik "Terima" padahal pembeli baru saja membatalkan.
 */
const ALLOWED_FROM = {
  sellerRespond: ["pending", "counter_buyer"], // terima / tolak / counter oleh penjual
  buyerRespond: ["counter_seller"], // terima / counter balik oleh pembeli
  cancel: ["pending", "counter_buyer", "counter_seller", "accepted"],
};

/** Ambil penawaran terbaru dari storage bila statusnya masih boleh diubah */
function findEditable(offers, offerId, allowed) {
  const idx = offers.findIndex((o) => o.id === offerId);
  if (idx === -1) return -1;
  return allowed.includes(offers[idx].status) ? idx : -1;
}

/** Simpan array penawaran ke localStorage */
function saveOffers(offers) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(offers));
  } catch (e) {}
}

const server = createServerSync({
  endpoint: "/api/offers",
  read: getOffers,
  write: saveOffers,
  order: "oldest", // createOffer menambah di akhir; getMyOffer mengambil yang pertama cocok
  isMine: (o, user) => user.role === "admin" || o.buyerId === user.username || o.sellerId === user.username,
});

/** Ambil nego terbaru dari server (dipanggil berkala oleh App) */
export const syncOffers = server.sync;

/** Simpan perubahan satu penawaran secara lokal lalu kirim ke server */
function commit(offers, idx) {
  offers[idx] = server.markPending(offers[idx]);
  saveOffers(offers);
  server.push(offers[idx]);
  return offers[idx];
}

/**
 * Buat penawaran baru oleh buyer.
 * @param {object} param0
 * @param {number|string} param0.itemId
 * @param {string} param0.buyerId   - username buyer
 * @param {string} param0.buyerName - nama lengkap buyer
 * @param {number} param0.price     - harga yang ditawarkan
 * @param {string} param0.itemTitle - judul barang
 * @param {string} [param0.sellerId] - username penjual (untuk mencegah menawar barang sendiri)
 * @returns penawaran baru, atau null bila pembeli = penjual
 */
export function createOffer({ itemId, buyerId, buyerName, price, itemTitle, sellerId }) {
  if (!buyerId || (sellerId && buyerId === sellerId)) return null;
  const offers = getOffers();
  // Hapus penawaran lama dari buyer yang sama untuk item yang sama
  // (kecuali yang sudah checkout, agar riwayatnya tetap ada)
  const filtered = offers.filter(
    (o) => !(o.itemId === itemId && o.buyerId === buyerId && o.status !== "checked_out")
  );

  const newOffer = {
    id: Date.now(),
    itemId,
    buyerId,
    buyerName,
    itemTitle,
    sellerId: sellerId || null,
    price,          // harga saat ini (bisa diubah saat counter)
    originalPrice: price,
    status: "pending", // pending | accepted | rejected | counter_buyer | counter_seller | cancelled | checked_out
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    history: [
      {
        actor: "buyer",
        price,
        note: `${buyerName} mengajukan harga Rp${price.toLocaleString("id-ID")}`,
        time: new Date().toISOString(),
      },
    ],
  };

  filtered.push(newOffer);
  return commit(filtered, filtered.length - 1);
}

/**
 * Menerima harga saat ini.
 * @param {"seller"|"buyer"} actor - siapa yang menyetujui (default: penjual)
 */
export function acceptOffer(offerId, actor = "seller") {
  const offers = getOffers();
  const allowed = actor === "buyer" ? ALLOWED_FROM.buyerRespond : ALLOWED_FROM.sellerRespond;
  const idx = findEditable(offers, offerId, allowed);
  if (idx === -1) return null;
  offers[idx] = {
    ...offers[idx],
    status: "accepted",
    updatedAt: new Date().toISOString(),
    history: [
      ...offers[idx].history,
      {
        actor,
        price: offers[idx].price,
        note: `${actor === "buyer" ? "Pembeli" : "Penjual"} menerima harga Rp${offers[idx].price.toLocaleString("id-ID")}`,
        time: new Date().toISOString(),
      },
    ],
  };
  return commit(offers, idx);
}

/**
 * Penjual menolak penawaran.
 */
export function rejectOffer(offerId) {
  const offers = getOffers();
  const idx = findEditable(offers, offerId, ALLOWED_FROM.sellerRespond);
  if (idx === -1) return null;
  offers[idx] = {
    ...offers[idx],
    status: "rejected",
    updatedAt: new Date().toISOString(),
    history: [
      ...offers[idx].history,
      {
        actor: "seller",
        price: offers[idx].price,
        note: "Penjual menolak penawaran.",
        time: new Date().toISOString(),
      },
    ],
  };
  return commit(offers, idx);
}

/**
 * Penjual mengajukan counter offer (minta ganti harga).
 */
export function counterOffer(offerId, newPrice) {
  const offers = getOffers();
  const idx = findEditable(offers, offerId, ALLOWED_FROM.sellerRespond);
  if (idx === -1) return null;
  offers[idx] = {
    ...offers[idx],
    price: newPrice,
    status: "counter_seller",
    updatedAt: new Date().toISOString(),
    history: [
      ...offers[idx].history,
      {
        actor: "seller",
        price: newPrice,
        note: `Penjual mengusulkan harga Rp${newPrice.toLocaleString("id-ID")}`,
        time: new Date().toISOString(),
      },
    ],
  };
  return commit(offers, idx);
}

/**
 * Buyer membalas counter offer dari penjual (ajukan ulang harga).
 */
export function buyerCounterOffer(offerId, newPrice, buyerName) {
  const offers = getOffers();
  const idx = findEditable(offers, offerId, ALLOWED_FROM.buyerRespond);
  if (idx === -1) return null;
  offers[idx] = {
    ...offers[idx],
    price: newPrice,
    status: "counter_buyer",
    updatedAt: new Date().toISOString(),
    history: [
      ...offers[idx].history,
      {
        actor: "buyer",
        price: newPrice,
        note: `${buyerName} mengajukan ulang harga Rp${newPrice.toLocaleString("id-ID")}`,
        time: new Date().toISOString(),
      },
    ],
  };
  return commit(offers, idx);
}

/**
 * Buyer membatalkan deal (setelah penjual terima tapi buyer cancel di popup).
 */
export function cancelDeal(offerId) {
  const offers = getOffers();
  const idx = findEditable(offers, offerId, ALLOWED_FROM.cancel);
  if (idx === -1) return null;
  offers[idx] = {
    ...offers[idx],
    status: "cancelled",
    updatedAt: new Date().toISOString(),
  };
  return commit(offers, idx);
}

/**
 * Tandai penawaran yang sudah deal sebagai sudah checkout (dibuat transaksinya).
 * Hanya berhasil sekali, sehingga checkout ganda untuk deal yang sama ditolak.
 */
export function markOfferCheckedOut(offerId, transactionId) {
  const offers = getOffers();
  const idx = findEditable(offers, offerId, ["accepted"]);
  if (idx === -1) return null;
  offers[idx] = {
    ...offers[idx],
    status: "checked_out",
    transactionId,
    updatedAt: new Date().toISOString(),
  };
  return commit(offers, idx);
}

/** Apakah penawaran masih bisa di-checkout (status accepted) */
export function isOfferCheckoutable(offerId) {
  const offer = getOffers().find((o) => o.id === offerId);
  return !!offer && offer.status === "accepted";
}

/**
 * Ambil penawaran aktif milik buyer untuk item tertentu.
 */
export function getMyOffer(itemId, buyerId) {
  const offers = getOffers();
  return (
    offers.find(
      (o) =>
        String(o.itemId) === String(itemId) &&
        o.buyerId === buyerId &&
        !["rejected", "cancelled"].includes(o.status)
    ) || null
  );
}

/**
 * Ambil semua penawaran yang masuk untuk item tertentu (sisi penjual).
 */
export function getOffersForItem(itemId) {
  const offers = getOffers();
  return offers.filter(
    (o) =>
      String(o.itemId) === String(itemId) &&
      !["rejected", "cancelled"].includes(o.status)
  );
}

