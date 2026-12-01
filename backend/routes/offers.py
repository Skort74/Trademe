"""
Nego harga untuk frontend TradeMe (src/utils/negotiation.js).

Record frontend:
  { id (angka), itemId, itemTitle, buyerId, buyerName, sellerId, price, originalPrice,
    status: pending | counter_buyer | counter_seller | accepted | rejected | cancelled | checked_out,
    history: [{ actor, price, note, time }], transactionId?, createdAt, updatedAt }

Disimpan lewat PUT /api/offers/<id> (buat atau perbarui). Seperti di frontend, tawaran
baru dari pembeli yang sama untuk barang yang sama menggantikan tawaran lamanya
(kecuali yang sudah checkout). Kolom lama (harga_awal, harga_tawaran, status_negosiasi,
barang_id, pembeli_id, penjual_id) tetap diisi.
"""

import json

from flask import Blueprint, g, jsonify, request

from routes.auth_utils import token_required
from routes.items import _error, _with_db
from routes.orders import _barang, _iso, _number, _parse_time, _user_id

offers_bp = Blueprint("offers", __name__)

STATUS_LAMA = {
    "pending": "pending", "counter_buyer": "pending", "counter_seller": "pending",
    "accepted": "diterima", "checked_out": "diterima",
    "rejected": "ditolak", "cancelled": "dibatalkan",
}
DITANGANI = {"id", "itemId", "itemTitle", "buyerId", "buyerName", "sellerId", "price",
             "originalPrice", "status", "history", "transactionId", "createdAt", "updatedAt"}

SELECT_OFFERS = """
    SELECT n.*, pb.username AS pembeli_username, pj.username AS penjual_username
    FROM negosiasi n
    LEFT JOIN `user` pb ON pb.user_id = n.pembeli_id
    LEFT JOIN `user` pj ON pj.user_id = n.penjual_id
    WHERE n.kode_nego IS NOT NULL
"""


def _to_frontend(row):
    record = json.loads(row["data_tambahan"]) if row.get("data_tambahan") else {}
    kode_barang = row.get("kode_barang") or ""
    record.update({
        "id": int(row["kode_nego"]) if row["kode_nego"].isdigit() else row["kode_nego"],
        "itemId": int(kode_barang) if kode_barang.isdigit() else kode_barang,
        "itemTitle": row.get("nama_barang") or "",
        "buyerId": row.get("pembeli_username"),
        "buyerName": row.get("nama_pembeli") or "",
        "sellerId": row.get("penjual_username"),
        "price": int(row["harga_tawaran"]) if row.get("harga_tawaran") is not None else None,
        "originalPrice": int(row["harga_awal"]) if row.get("harga_awal") is not None else None,
        "status": row["status"],
        "history": json.loads(row["riwayat"]) if row.get("riwayat") else [],
        "createdAt": _iso(row.get("dibuat")),
        "updatedAt": _iso(row.get("diperbarui")),
    })
    if row.get("kode_transaksi"):
        record["transactionId"] = row["kode_transaksi"]
    return record


def _columns(cursor, record):
    status = record.get("status") or "pending"
    if status not in STATUS_LAMA:
        raise ValueError("Status nego tidak valid")
    history = record.get("history") or []
    if not isinstance(history, list):
        raise ValueError("Riwayat nego tidak valid")
    barang = _barang(cursor, record.get("itemId"))
    return {
        "kode_barang": str(record.get("itemId")) if record.get("itemId") is not None else None,
        "barang_id": barang["barang_id"] if barang else None,
        "nama_barang": (record.get("itemTitle") or "")[:150],
        "pembeli_id": _user_id(cursor, record.get("buyerId")),
        "nama_pembeli": (record.get("buyerName") or "")[:100],
        "penjual_id": _user_id(cursor, record.get("sellerId")) or (barang["pemilik_id"] if barang else None),
        "harga_tawaran": _number(record.get("price")),
        "harga_awal": _number(record.get("originalPrice")),
        "status": status,
        "status_negosiasi": STATUS_LAMA[status],
        "riwayat": json.dumps(history),
        "kode_transaksi": record.get("transactionId") or None,
        "dibuat": _parse_time(record.get("createdAt")),
        "diperbarui": _parse_time(record.get("updatedAt")),
        "data_tambahan": json.dumps({k: v for k, v in record.items() if k not in DITANGANI and not k.startswith("_")}),
    }


@offers_bp.get("/api/offers")
@token_required
def list_offers():
    """Admin: semua nego. Pengguna: nego di mana ia pembeli atau penjual."""
    def work(connection, cursor):
        me = int(g.current_user["sub"])
        if g.current_user.get("role") == "admin":
            cursor.execute(SELECT_OFFERS + " ORDER BY n.dibuat DESC")
        else:
            cursor.execute(SELECT_OFFERS + " AND (n.pembeli_id = %s OR n.penjual_id = %s) ORDER BY n.dibuat DESC", (me, me))
        return jsonify({"status": "success", "data": [_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@offers_bp.put("/api/offers/<kode>")
@token_required
def save_offer(kode):
    """Buat (oleh pembeli) atau perbarui (pembeli/penjual) sebuah nego."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")
    if len(kode) > 20:
        return _error("ID nego terlalu panjang")

    def work(connection, cursor):
        me = int(g.current_user["sub"])
        is_admin = g.current_user.get("role") == "admin"
        cursor.execute("SELECT negosiasi_id, pembeli_id, penjual_id FROM negosiasi WHERE kode_nego = %s FOR UPDATE", (kode,))
        existing = cursor.fetchone()
        cols = _columns(cursor, body)

        if existing:
            if not (is_admin or me in (existing["pembeli_id"], existing["penjual_id"])):
                return _error("Anda bukan pihak dalam nego ini", 403)
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE negosiasi SET {assignments} WHERE negosiasi_id = %s", [*cols.values(), existing["negosiasi_id"]])
        else:
            if not (is_admin or me == cols["pembeli_id"]):
                return _error("Nego hanya bisa dibuat oleh pembeli", 403)
            if cols["pembeli_id"] and cols["pembeli_id"] == cols["penjual_id"]:
                return _error("Tidak bisa menawar barang sendiri", 400)
            # Sama seperti createOffer di frontend: tawaran lama yang belum checkout diganti
            cursor.execute(
                "DELETE FROM negosiasi WHERE kode_barang = %s AND pembeli_id = %s AND status <> 'checked_out'",
                (cols["kode_barang"], cols["pembeli_id"]),
            )
            cols["kode_nego"] = kode
            names = ", ".join(f"`{c}`" for c in cols)
            cursor.execute(f"INSERT INTO negosiasi ({names}) VALUES ({', '.join(['%s'] * len(cols))})", list(cols.values()))
        connection.commit()
        cursor.execute(SELECT_OFFERS + " AND n.kode_nego = %s", (kode,))
        return jsonify({"status": "success", "data": _to_frontend(cursor.fetchone())}), (200 if existing else 201)
    return _with_db(work)
