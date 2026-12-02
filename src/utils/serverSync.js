// src/utils/serverSync.js
// Sinkronisasi data lokal (localStorage) dengan backend untuk record yang ID-nya dibuat frontend
// (transaksi, nego, ...). Halaman tetap membaca/menulis lokal secara sinkron seperti biasa;
// modul ini mengirim perubahan ke server di belakang layar dan mengambil data terbaru.
//
// - Record yang belum terkirim ditandai _pending dan dikirim ulang saat sync (mis. server mati).
// - localStorage dipakai bersama semua tab, jadi sync tidak menghapus record milik sesi lain.

import { apiRequest, assetUrl, serverPath } from "./api";
import { getCurrentSession } from "./auth";

/** Event saat server menolak sebuah record: detail = { endpoint, id, message } */
export const SERVER_REJECTED_EVENT = "trademe-server-rejected";

/**
 * @param {object} o
 * @param {string} o.endpoint       mis. "/api/orders" (GET daftar, PUT /<id> simpan)
 * @param {() => object[]} o.read   baca semua record lokal
 * @param {(list: object[]) => void} o.write  simpan semua record lokal
 * @param {string[]} [o.imageFields] field berisi foto (data URL / path server)
 * @param {(record, user) => boolean} o.isMine  record ini memang terlihat oleh user di server
 * @param {"newest"|"oldest"} [o.order]  urutan simpan lokal (ikuti urutan asli koleksinya)
 */
export function createServerSync({ endpoint, read, write, imageFields = [], isMine, order = "newest" }) {
  const fromServer = (record) => {
    const out = { ...record };
    imageFields.forEach((f) => {
      if (out[f]) out[f] = assetUrl(out[f]);
    });
    return out;
  };

  const toServer = (record) => {
    const { _pending, ...body } = record;
    imageFields.forEach((f) => {
      if (body[f]) body[f] = serverPath(body[f]);
    });
    return body;
  };

  // Record tanpa tanggal (mis. data awal) dianggap paling lama, agar urutan tetap stabil
  const time = (r) => new Date(r.createdAt || 0).getTime() || 0;

  const replaceLocal = (id, next) => {
    const list = read();
    if (list.some((r) => r.id === id)) write(list.map((r) => (r.id === id ? next : r)));
  };

  /** Kirim satu record ke server (PUT = buat atau perbarui) */
  const push = async (record) => {
    const token = getCurrentSession()?.token;
    if (!token) return; // tetap _pending; terkirim setelah login dengan backend
    try {
      const res = await apiRequest(`${endpoint}/${encodeURIComponent(record.id)}`, {
        method: "PUT",
        body: toServer(record),
        token,
      });
      const latest = read().find((r) => r.id === record.id);
      if (res.ok) {
        // Jangan timpa bila ada perubahan lokal yang lebih baru dari yang dikirim
        if (!latest || latest.updatedAt === record.updatedAt) replaceLocal(record.id, fromServer(res.data.data));
      } else if (latest) {
        console.warn(`Server menolak ${record.id}: ${res.data.message}`);
        try {
          window.dispatchEvent(
            new CustomEvent(SERVER_REJECTED_EVENT, { detail: { endpoint, id: record.id, message: res.data.message } })
          );
        } catch (e) {}
        const { _pending, ...rest } = latest;
        replaceLocal(record.id, rest);
      }
    } catch (e) {
      // server mati: biarkan _pending, dikirim ulang saat sync berikutnya
    }
  };

  /** Ambil data terbaru dari server lalu gabungkan dengan data lokal */
  const sync = async () => {
    const user = getCurrentSession();
    if (!user?.token) return false;
    let res;
    try {
      res = await apiRequest(endpoint, { token: user.token });
    } catch (e) {
      return false;
    }
    if (!res.ok) return false;
    const local = read();
    const localById = new Map(local.map((r) => [r.id, r]));
    const fromSrv = res.data.data.map(fromServer);
    const srvIds = new Set(fromSrv.map((r) => r.id));
    const merged = [
      ...fromSrv.map((r) => (localById.get(r.id)?._pending ? localById.get(r.id) : r)),
      ...local.filter((r) => !srvIds.has(r.id) && (r._pending || !isMine(r, user))),
    ].sort((a, b) => (time(b) - time(a)) * (order === "newest" ? 1 : -1));
    if (JSON.stringify(merged) !== JSON.stringify(local)) write(merged);
    merged.filter((r) => r._pending).forEach(push);
    return true;
  };

  /** Hapus di server (record lokal sudah dihapus pemanggil) */
  const remove = async (id) => {
    const token = getCurrentSession()?.token;
    if (!token) return;
    try {
      const res = await apiRequest(`${endpoint}/${encodeURIComponent(id)}`, { method: "DELETE", token });
      if (!res.ok) {
        console.warn(`Server menolak hapus ${id}: ${res.data.message}`);
        sync(); // kembalikan dari server
      }
    } catch (e) {
      // server mati: akan muncul lagi saat sync berikutnya bila belum terhapus di server
    }
  };

  /** Tandai record berubah lalu kirim; dipakai setelah record disimpan lokal */
  const markPending = (record) => ({ ...record, _pending: true });

  return { push, sync, remove, markPending };
}
