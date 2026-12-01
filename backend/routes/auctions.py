"""
Lelang untuk frontend TradeMe (HalamanDetailLelang, Panel Admin).

  GET  /api/auction-bids             semua tawaran (riwayat tampil untuk semua pengguna)
  PUT  /api/auction-bids/<id>        pasang tawaran (sekali; kirim ulang id sama = diabaikan)
  GET  /api/auction-results          hasil lelang (pemenang / ditutup)
  PUT  /api/auction-results/<id>     simpan hasil (admin)
  DELETE /api/auction-results/<id>   batalkan penetapan (admin)

Server memeriksa tawaran seperti halaman lelang: minimal harga awal, atau tawaran tertinggi
+ kelipatan; tidak boleh menawar barang sendiri; tidak bisa setelah berakhir / ditetapkan.
Tabel lama penawaran_lelang & lelang dipakai, ditambah kolom untuk data frontend.
"""

import json
from datetime import datetime

from flask import Blueprint, g, jsonify, request

from routes.auth_utils import admin_required, token_required
from routes.items import _error, _save_image, _with_db
from routes.orders import _barang, _iso, _number, _parse_time, _user_id

auctions_bp = Blueprint("auctions", __name__)

DEFAULT_INCREMENT = 15000  # sama dengan HalamanDetailLelang.jsx

SELECT_BIDS = """
    SELECT p.*, u.username AS penawar_username
    FROM penawaran_lelang p LEFT JOIN `user` u ON u.user_id = p.user_id
    WHERE p.kode_penawaran IS NOT NULL
"""
SELECT_RESULTS = """
    SELECT l.*, u.username AS pemenang_username
    FROM lelang l LEFT JOIN `user` u ON u.user_id = l.pemenang_id
    WHERE l.kode_hasil IS NOT NULL
"""


def _extra(row):
    return json.loads(row["data_tambahan"]) if row.get("data_tambahan") else {}


def _kode_barang_out(value):
    value = value or ""
    return int(value) if value.isdigit() else value


def _bid_to_frontend(row):
    record = _extra(row)
    record.update({
        "id": row["kode_penawaran"],
        "itemId": _kode_barang_out(row.get("kode_barang")),
        "itemTitle": row.get("nama_barang") or "",
        "itemImage": row.get("foto_barang") or "",
        "sellerName": row.get("nama_penjual") or "",
        "bidderId": row.get("penawar_username"),
        "bidderName": row.get("nama_penawar") or "",
        "amount": int(row["jumlah_penawaran"]),
        "createdAt": _iso(row.get("waktu_penawaran")),
        "updatedAt": _iso(row.get("diperbarui")),
    })
    return record


def _result_to_frontend(row):
    record = _extra(row)
    record.update({
        "id": row["kode_hasil"],
        "itemId": _kode_barang_out(row.get("kode_barang")),
        "itemTitle": row.get("nama_barang") or "",
        "status": row["status_hasil"],
        "createdAt": _iso(row.get("dibuat")),
        "updatedAt": _iso(row.get("diperbarui")),
    })
    for field, col in (("winnerName", "nama_pemenang"), ("bidId", "kode_penawaran"), ("transactionId", "kode_transaksi")):
        if row.get(col) is not None:
            record[field] = row[col]
    if row.get("pemenang_username"):
        record["winnerId"] = row["pemenang_username"]
    if row.get("harga_tertinggi") is not None:
        record["amount"] = int(row["harga_tertinggi"])
    return record


def _aturan_lelang(cursor, barang_id):
    """Harga awal, kelipatan, waktu berakhir dari data barang (sama dengan halaman lelang)."""
    cursor.execute("SELECT harga, lelang_info, pemilik_id FROM barang WHERE barang_id = %s", (barang_id,))
    row = cursor.fetchone() or {}
    info = json.loads(row["lelang_info"]) if row.get("lelang_info") else {}
    start = float(info.get("startPrice") or row.get("harga") or 0)
    increment = float(info.get("increment") or DEFAULT_INCREMENT)
    return start, increment, info.get("endsAt"), row.get("pemilik_id")


@auctions_bp.get("/api/auction-bids")
@token_required
def list_bids():
    def work(connection, cursor):
        cursor.execute(SELECT_BIDS + " ORDER BY p.waktu_penawaran DESC")
        return jsonify({"status": "success", "data": [_bid_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@auctions_bp.put("/api/auction-bids/<kode>")
@token_required
def place_bid(kode):
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or len(kode) > 40:
        return _error("Data tawaran tidak valid")

    def work(connection, cursor):
        me = int(g.current_user["sub"])
        cursor.execute(SELECT_BIDS + " AND p.kode_penawaran = %s", (kode,))
        existing = cursor.fetchone()
        if existing:  # tawaran tidak bisa diubah; kirim ulang dianggap berhasil
            return jsonify({"status": "success", "data": _bid_to_frontend(existing)})

        bidder = _user_id(cursor, body.get("bidderId"))
        if bidder != me:
            return _error("Tawaran hanya bisa dipasang atas nama sendiri", 403)
        amount = _number(body.get("amount"))
        if not amount or amount <= 0:
            raise ValueError("Jumlah tawaran tidak valid")
        barang = _barang(cursor, body.get("itemId"))
        if not barang:
            return _error("Barang lelang tidak ditemukan", 404)

        kode_barang = str(body.get("itemId"))
        # Kunci baris barang agar dua tawaran bersamaan diperiksa bergantian
        cursor.execute("SELECT barang_id FROM barang WHERE barang_id = %s FOR UPDATE", (barang["barang_id"],))
        cursor.fetchone()
        start, increment, ends_at, pemilik_id = _aturan_lelang(cursor, barang["barang_id"])
        if pemilik_id == me:
            return _error("Tidak bisa menawar barang lelang milik sendiri", 403)
        if ends_at and _parse_time(ends_at) and _parse_time(ends_at) <= datetime.utcnow():
            return _error("Lelang ini sudah berakhir")
        cursor.execute("SELECT 1 FROM lelang WHERE kode_barang = %s AND kode_hasil IS NOT NULL", (kode_barang,))
        if cursor.fetchone():
            return _error("Lelang ini sudah ditetapkan")
        cursor.execute("SELECT MAX(jumlah_penawaran) AS top FROM penawaran_lelang WHERE kode_barang = %s", (kode_barang,))
        top = cursor.fetchone()["top"]
        minimum = float(top) + increment if top is not None else start
        if amount < minimum:
            return _error(f"Penawaran minimal adalah Rp{int(minimum):,}".replace(",", "."))

        handled = {"id", "itemId", "itemTitle", "itemImage", "sellerName", "bidderId", "bidderName",
                   "amount", "createdAt", "updatedAt"}
        cursor.execute(
            """
            INSERT INTO penawaran_lelang (kode_penawaran, kode_barang, barang_id, user_id, nama_penawar,
                nama_barang, foto_barang, nama_penjual, jumlah_penawaran, waktu_penawaran, diperbarui, data_tambahan)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (kode, kode_barang, barang["barang_id"], me, (body.get("bidderName") or "")[:100],
             (body.get("itemTitle") or "")[:150], _save_image(body.get("itemImage")), (body.get("sellerName") or "")[:100],
             amount, _parse_time(body.get("createdAt")) or datetime.utcnow(),
             _parse_time(body.get("updatedAt")) or datetime.utcnow(),
             json.dumps({k: v for k, v in body.items() if k not in handled and not k.startswith("_")})),
        )
        connection.commit()
        cursor.execute(SELECT_BIDS + " AND p.kode_penawaran = %s", (kode,))
        return jsonify({"status": "success", "data": _bid_to_frontend(cursor.fetchone())}), 201
    return _with_db(work)


@auctions_bp.get("/api/auction-results")
@token_required
def list_results():
    def work(connection, cursor):
        cursor.execute(SELECT_RESULTS + " ORDER BY l.dibuat DESC")
        return jsonify({"status": "success", "data": [_result_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@auctions_bp.put("/api/auction-results/<kode>")
@admin_required
def save_result(kode):
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or len(kode) > 40:
        return _error("Data hasil lelang tidak valid")

    def work(connection, cursor):
        barang = _barang(cursor, body.get("itemId"))
        status = body.get("status") or "Pemenang Ditetapkan"
        handled = {"id", "itemId", "itemTitle", "status", "winnerId", "winnerName", "amount", "bidId",
                   "transactionId", "createdAt", "updatedAt"}
        cols = {
            "kode_barang": str(body.get("itemId")),
            "barang_id": barang["barang_id"] if barang else None,
            "penjual_id": barang["pemilik_id"] if barang else None,
            "nama_barang": (body.get("itemTitle") or "")[:150],
            "pemenang_id": _user_id(cursor, body.get("winnerId")),
            "nama_pemenang": body.get("winnerName"),
            "harga_tertinggi": _number(body.get("amount")),
            "kode_penawaran": body.get("bidId"),
            "kode_transaksi": body.get("transactionId"),
            "status_hasil": status[:40],
            "status_lelang": "selesai" if status == "Pemenang Ditetapkan" else "dibatalkan",
            "dibuat": _parse_time(body.get("createdAt")) or datetime.utcnow(),
            "diperbarui": _parse_time(body.get("updatedAt")) or datetime.utcnow(),
            "data_tambahan": json.dumps({k: v for k, v in body.items() if k not in handled and not k.startswith("_")}),
        }
        cursor.execute("SELECT lelang_id FROM lelang WHERE kode_hasil = %s FOR UPDATE", (kode,))
        existing = cursor.fetchone()
        if existing:
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE lelang SET {assignments} WHERE lelang_id = %s", [*cols.values(), existing["lelang_id"]])
        else:
            cols["kode_hasil"] = kode
            names = ", ".join(f"`{c}`" for c in cols)
            cursor.execute(f"INSERT INTO lelang ({names}) VALUES ({', '.join(['%s'] * len(cols))})", list(cols.values()))
        connection.commit()
        cursor.execute(SELECT_RESULTS + " AND l.kode_hasil = %s", (kode,))
        return jsonify({"status": "success", "data": _result_to_frontend(cursor.fetchone())}), (200 if existing else 201)
    return _with_db(work)


@auctions_bp.delete("/api/auction-results/<kode>")
@admin_required
def delete_result(kode):
    def work(connection, cursor):
        cursor.execute("DELETE FROM lelang WHERE kode_hasil = %s", (kode,))
        connection.commit()
        return jsonify({"status": "success", "message": "Penetapan lelang dibatalkan"})
    return _with_db(work)
