"""
Tukar barang untuk frontend TradeMe (src/utils/swap.js).

Record frontend:
  { id: "TKR-...", itemId, itemTitle, itemImage, ownerId, ownerName, requesterId, requesterName,
    offeredName, offeredCondition, offeredDescription, offeredImage, message,
    status: Menunggu | Diterima | Ditolak, autoRejected?, proposals: [{ by, location, coords, time, at }],
    events: [{ by, time }], transactionId, meetingAgreedAt?, createdAt, updatedAt }

Disimpan lewat PUT /api/swaps/<id> (buat oleh pengaju; perbarui oleh pemilik/pengaju/admin).
Karena kedua pihak bergantian menambah usulan & riwayat, daftar proposals dan events
digabung (tidak saling menimpa). Status selesai/batal tukar ada di transaksinya (/api/orders).
"""

import json

from flask import Blueprint, g, jsonify, request

from routes.auth_utils import token_required
from routes.items import _error, _save_image, _with_db
from routes.orders import _barang, _iso, _parse_time, _user_id

swaps_bp = Blueprint("swaps", __name__)

STATUS = {"Menunggu", "Diterima", "Ditolak"}
KOLOM_TEKS = {
    "itemTitle": ("nama_barang", 150), "ownerName": ("nama_pemilik", 100),
    "requesterName": ("nama_pengaju", 100), "offeredName": ("barang_ditawarkan", 150),
    "offeredCondition": ("kondisi_ditawarkan", 50), "offeredDescription": ("deskripsi_ditawarkan", None),
    "message": ("pesan", None), "transactionId": ("kode_transaksi", 40),
}
DITANGANI = set(KOLOM_TEKS) | {"id", "itemId", "itemImage", "offeredImage", "ownerId", "requesterId",
                               "status", "autoRejected", "proposals", "events", "createdAt", "updatedAt"}

SELECT_SWAPS = """
    SELECT t.*, pm.username AS pemilik_username, pg.username AS pengaju_username
    FROM tukar t
    LEFT JOIN `user` pm ON pm.user_id = t.pemilik_id
    LEFT JOIN `user` pg ON pg.user_id = t.pengaju_id
"""


def _merge(old, new, key):
    """Gabung dua daftar (urut waktu) tanpa duplikat, berdasarkan fungsi kunci."""
    seen, out = set(), []
    for item in (old or []) + (new or []):
        k = key(item)
        if k not in seen:
            seen.add(k)
            out.append(item)
    return out


def _to_frontend(row):
    record = json.loads(row["data_tambahan"]) if row.get("data_tambahan") else {}
    for field, (col, _) in KOLOM_TEKS.items():
        if row.get(col) is not None:
            record[field] = row[col]
    kode_barang = row.get("kode_barang") or ""
    record.update({
        "id": row["kode_tukar"],
        "itemId": int(kode_barang) if kode_barang.isdigit() else kode_barang,
        "itemImage": row.get("foto_barang") or "",
        "offeredImage": row.get("foto_ditawarkan") or "",
        "ownerId": row.get("pemilik_username"),
        "requesterId": row.get("pengaju_username"),
        "status": row["status"],
        "proposals": json.loads(row["usulan_temu"]) if row.get("usulan_temu") else [],
        "events": json.loads(row["riwayat"]) if row.get("riwayat") else [],
        "createdAt": _iso(row.get("dibuat")),
        "updatedAt": _iso(row.get("diperbarui")),
    })
    if "transactionId" not in record:
        record["transactionId"] = None
    if row.get("ditolak_otomatis"):
        record["autoRejected"] = True
    return record


def _columns(cursor, record, existing=None):
    status = record.get("status") or "Menunggu"
    if status not in STATUS:
        raise ValueError("Status tukar tidak valid")
    proposals = record.get("proposals") or []
    events = record.get("events") or []
    if not isinstance(proposals, list) or not isinstance(events, list):
        raise ValueError("Data usulan tidak valid")
    if existing:
        proposals = _merge(json.loads(existing["usulan_temu"] or "[]"), proposals, lambda p: (p.get("by"), p.get("at")))
        events = _merge(json.loads(existing["riwayat"] or "[]"), events, lambda e: (e.get("by"), e.get("time")))
    barang = _barang(cursor, record.get("itemId"))
    cols = {
        "kode_barang": str(record.get("itemId")) if record.get("itemId") is not None else None,
        "barang_id": barang["barang_id"] if barang else None,
        "foto_barang": _save_image(record.get("itemImage")),
        "foto_ditawarkan": _save_image(record.get("offeredImage")),
        "pemilik_id": _user_id(cursor, record.get("ownerId")) or (barang["pemilik_id"] if barang else None),
        "pengaju_id": _user_id(cursor, record.get("requesterId")),
        "status": status,
        "ditolak_otomatis": 1 if record.get("autoRejected") else 0,
        "usulan_temu": json.dumps(proposals),
        "riwayat": json.dumps(events),
        "dibuat": _parse_time(record.get("createdAt")),
        "diperbarui": _parse_time(record.get("updatedAt")),
        "data_tambahan": json.dumps({k: v for k, v in record.items() if k not in DITANGANI and not k.startswith("_")}),
    }
    for field, (col, limit) in KOLOM_TEKS.items():
        value = record.get(field)
        cols[col] = value[:limit] if limit and isinstance(value, str) else value
    return cols


@swaps_bp.get("/api/swaps")
@token_required
def list_swaps():
    """Admin: semua pengajuan. Pengguna: pengajuan di mana ia pemilik barang atau pengaju."""
    def work(connection, cursor):
        me = int(g.current_user["sub"])
        if g.current_user.get("role") == "admin":
            cursor.execute(SELECT_SWAPS + " ORDER BY t.dibuat DESC")
        else:
            cursor.execute(SELECT_SWAPS + " WHERE t.pemilik_id = %s OR t.pengaju_id = %s ORDER BY t.dibuat DESC", (me, me))
        return jsonify({"status": "success", "data": [_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@swaps_bp.put("/api/swaps/<kode>")
@token_required
def save_swap(kode):
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")
    if len(kode) > 40:
        return _error("ID tukar terlalu panjang")

    def work(connection, cursor):
        me = int(g.current_user["sub"])
        is_admin = g.current_user.get("role") == "admin"
        cursor.execute("SELECT * FROM tukar WHERE kode_tukar = %s FOR UPDATE", (kode,))
        existing = cursor.fetchone()
        cols = _columns(cursor, body, existing)
        if existing:
            if not (is_admin or me in (existing["pemilik_id"], existing["pengaju_id"])):
                return _error("Anda bukan pihak dalam pengajuan tukar ini", 403)
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE tukar SET {assignments} WHERE kode_tukar = %s", [*cols.values(), kode])
        else:
            if not (is_admin or me == cols["pengaju_id"]):
                return _error("Pengajuan tukar hanya bisa dibuat oleh pengaju", 403)
            if cols["pengaju_id"] and cols["pengaju_id"] == cols["pemilik_id"]:
                return _error("Tidak bisa mengajukan tukar untuk barang sendiri", 400)
            cols["kode_tukar"] = kode
            names = ", ".join(f"`{c}`" for c in cols)
            cursor.execute(f"INSERT INTO tukar ({names}) VALUES ({', '.join(['%s'] * len(cols))})", list(cols.values()))
        connection.commit()
        cursor.execute(SELECT_SWAPS + " WHERE t.kode_tukar = %s", (kode,))
        return jsonify({"status": "success", "data": _to_frontend(cursor.fetchone())}), (200 if existing else 201)
    return _with_db(work)
