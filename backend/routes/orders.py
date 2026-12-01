"""
Transaksi untuk frontend TradeMe (checkout, konfirmasi COD, tukar barang, Panel Admin).

Bentuk JSON mengikuti record frontend (src/utils/adminStore.js → transactions):
  { id: "TRX-...", itemId, itemTitle, itemImage, category, buyerId, buyerName, sellerId,
    sellerName, amount, serviceFee, total, paymentMethod, deliveryMethod, meetingTime,
    meetingLocation, notes, status, createdAt, updatedAt, ...field lain }

ID transaksi dibuat frontend (dipakai langsung di alur nego/tukar), lalu disimpan lewat
PUT /api/orders/<id> (buat baru atau perbarui). Field di luar kolom tabel disimpan utuh
di kolom data_tambahan, sehingga record kembali persis seperti yang dikirim.
Kolom lama (barang_id, penjual_id, pembeli_id, status_transaksi) tetap diisi untuk route lain.
"""

import json
from datetime import datetime, timezone

from flask import Blueprint, g, jsonify, request

from routes.auth_utils import token_required
from routes.items import _save_image, _with_db, _error

orders_bp = Blueprint("orders", __name__)

# Status frontend → status lama (dibaca route transaksi/admin lama)
STATUS_LAMA = {
    "Menunggu Pembayaran": "menunggu_pembayaran",
    "Selesai": "selesai",
    "Dibatalkan": "dibatalkan",
    "Dana Dikembalikan": "dibatalkan",
}
STATUS_VALID = {
    "Menunggu Pembayaran", "Menunggu COD", "Menunggu Pertemuan", "Dibayar", "Dikirim",
    "Selesai", "Dibatalkan", "Dana Dikembalikan",
}
# field frontend → kolom (teks/angka langsung)
KOLOM = {
    "itemTitle": "nama_barang", "category": "kategori", "buyerName": "nama_pembeli",
    "sellerName": "nama_penjual", "amount": "harga", "serviceFee": "biaya_layanan",
    "total": "total", "paymentMethod": "metode_pembayaran", "deliveryMethod": "metode_pengiriman",
    "meetingTime": "waktu_temu", "meetingLocation": "lokasi_temu", "notes": "catatan",
}
DITANGANI = set(KOLOM) | {"id", "itemId", "itemImage", "buyerId", "sellerId", "status", "createdAt", "updatedAt"}
GAMBAR_TAMBAHAN = ("offeredImage",)

SELECT_ORDERS = """
    SELECT t.*, pb.username AS pembeli_username, pj.username AS penjual_username
    FROM transaksi t
    LEFT JOIN `user` pb ON pb.user_id = t.pembeli_id
    LEFT JOIN `user` pj ON pj.user_id = t.penjual_id
    WHERE t.kode_transaksi IS NOT NULL
"""


def _parse_time(value):
    """ISO dari frontend (UTC, akhiran Z) → datetime UTC tanpa zona untuk MySQL."""
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _iso(dt):
    return dt.isoformat(timespec="milliseconds") + "Z" if dt else None


def _number(value):
    try:
        return float(value) if value not in (None, "") else None
    except (TypeError, ValueError):
        raise ValueError("Nilai harga tidak valid")


def _to_frontend(row):
    record = json.loads(row["data_tambahan"]) if row.get("data_tambahan") else {}
    for field, col in KOLOM.items():
        value = row.get(col)
        if value is None:
            continue
        record[field] = int(value) if col in ("harga", "biaya_layanan", "total") else value
    kode_barang = row.get("kode_barang")
    record.update({
        "id": row["kode_transaksi"],
        "itemId": int(kode_barang) if kode_barang and kode_barang.isdigit() else kode_barang,
        "itemImage": row.get("foto_barang") or "",
        "buyerId": row.get("pembeli_username") or record.get("buyerId"),
        "status": row["status"],
        "createdAt": _iso(row.get("tanggal_transaksi")),
        "updatedAt": _iso(row.get("diperbarui")) or _iso(row.get("tanggal_transaksi")),
    })
    if row.get("penjual_username"):
        record["sellerId"] = row["penjual_username"]
    return record


def _user_id(cursor, username):
    if not username:
        return None
    cursor.execute("SELECT user_id FROM `user` WHERE username = %s", (username,))
    row = cursor.fetchone()
    return row["user_id"] if row else None


def _barang(cursor, item_id):
    """itemId frontend: angka = barang bawaan (kode_produk), "upl-<id>" = barang unggahan."""
    text = str(item_id or "")
    if text.startswith("upl-") and text[4:].isdigit():
        cursor.execute("SELECT barang_id, pemilik_id FROM barang WHERE barang_id = %s", (int(text[4:]),))
    elif text.isdigit():
        cursor.execute("SELECT barang_id, pemilik_id FROM barang WHERE kode_produk = %s", (int(text),))
    else:
        return None
    return cursor.fetchone()


def _columns(cursor, record):
    status = record.get("status") or "Menunggu Pembayaran"
    if status not in STATUS_VALID:
        raise ValueError("Status transaksi tidak valid")
    barang = _barang(cursor, record.get("itemId"))
    pembeli_id = _user_id(cursor, record.get("buyerId"))
    penjual_id = _user_id(cursor, record.get("sellerId")) or (barang["pemilik_id"] if barang else None)

    extra = {k: v for k, v in record.items() if k not in DITANGANI and not k.startswith("_")}
    for key in GAMBAR_TAMBAHAN:
        if key in extra:
            extra[key] = _save_image(extra[key]) or ""
    if record.get("buyerId") and not pembeli_id:
        extra["buyerId"] = record["buyerId"]  # mis. "tamu"

    cols = {
        "kode_barang": str(record.get("itemId")) if record.get("itemId") is not None else None,
        "barang_id": barang["barang_id"] if barang else None,
        "pembeli_id": pembeli_id,
        "penjual_id": penjual_id,
        "foto_barang": _save_image(record.get("itemImage")),
        "status": status,
        "status_transaksi": STATUS_LAMA.get(status, "diproses"),
        "tanggal_transaksi": _parse_time(record.get("createdAt")) or datetime.utcnow(),
        "diperbarui": _parse_time(record.get("updatedAt")) or datetime.utcnow(),
        "data_tambahan": json.dumps(extra),
    }
    for field, col in KOLOM.items():
        value = record.get(field)
        if col in ("harga", "biaya_layanan", "total"):
            value = _number(value)
        elif isinstance(value, str):
            value = value.strip()  # teks kosong tetap "" agar record kembali persis
        cols[col] = value
    if not cols["metode_pembayaran"]:
        cols["metode_pembayaran"] = "-"
    return cols


def _me(cursor):
    user = g.current_user
    return int(user["sub"]), user.get("role") == "admin"


@orders_bp.get("/api/orders")
@token_required
def list_orders():
    """Admin: semua transaksi. Pengguna: transaksi di mana ia pembeli atau penjual."""
    def work(connection, cursor):
        me, is_admin = _me(cursor)
        if is_admin:
            cursor.execute(SELECT_ORDERS + " ORDER BY t.tanggal_transaksi DESC")
        else:
            cursor.execute(SELECT_ORDERS + " AND (t.pembeli_id = %s OR t.penjual_id = %s) ORDER BY t.tanggal_transaksi DESC", (me, me))
        return jsonify({"status": "success", "data": [_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@orders_bp.put("/api/orders/<kode>")
@token_required
def save_order(kode):
    """Buat atau perbarui transaksi. Hanya pembeli, penjual, atau admin."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")
    if len(kode) > 40:
        return _error("ID transaksi terlalu panjang")

    def work(connection, cursor):
        me, is_admin = _me(cursor)
        cursor.execute("SELECT transaksi_id, pembeli_id, penjual_id FROM transaksi WHERE kode_transaksi = %s FOR UPDATE", (kode,))
        existing = cursor.fetchone()
        cols = _columns(cursor, {**body, "id": kode})
        allowed = is_admin or me in (cols["pembeli_id"], cols["penjual_id"])
        if existing:
            allowed = is_admin or me in (existing["pembeli_id"], existing["penjual_id"])
        if not allowed:
            return _error("Anda bukan pihak dalam transaksi ini", 403)

        if existing:
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE transaksi SET {assignments} WHERE transaksi_id = %s", [*cols.values(), existing["transaksi_id"]])
        else:
            cols["kode_transaksi"] = kode
            names = ", ".join(f"`{c}`" for c in cols)
            cursor.execute(f"INSERT INTO transaksi ({names}) VALUES ({', '.join(['%s'] * len(cols))})", list(cols.values()))
        connection.commit()
        cursor.execute(SELECT_ORDERS + " AND t.kode_transaksi = %s", (kode,))
        return jsonify({"status": "success", "data": _to_frontend(cursor.fetchone())}), (200 if existing else 201)
    return _with_db(work)
