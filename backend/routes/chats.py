"""
Chat untuk frontend TradeMe (src/utils/chat.js).

Percakapan frontend (satu per barang + pembeli):
  { id: "<itemId>__<buyerId>", itemId, product: {snapshot barang}, buyerId, buyerName,
    sellerId, sellerName, messages: [{ id, senderId, senderName, text, time }],
    lastRead: { <username>: iso }, createdAt, updatedAt }

Karena dua orang menulis ke percakapan yang sama, penyimpanannya dipisah:
  PUT  /api/conversations/<id>           simpan info percakapan (dibuat oleh pembeli)
  POST /api/conversations/<id>/messages  tambah satu pesan (idempotent per id pesan)
  POST /api/conversations/<id>/read      tandai sudah dibaca oleh user yang login
  GET  /api/conversations                percakapan milik user (admin: semua)
Pesan disimpan di tabel chat (kolom lama pengirim_id/penerima_id/pesan tetap diisi).
"""

import json
from datetime import datetime

from flask import Blueprint, g, jsonify, request

from routes.auth_utils import token_required
from routes.items import _error, _with_db
from routes.orders import _barang, _iso, _parse_time, _user_id

chats_bp = Blueprint("chats", __name__)

SELECT_CONVS = """
    SELECT p.*, pb.username AS pembeli_username, pj.username AS penjual_username
    FROM percakapan p
    LEFT JOIN `user` pb ON pb.user_id = p.pembeli_id
    LEFT JOIN `user` pj ON pj.user_id = p.penjual_id
"""


def _me():
    return int(g.current_user["sub"]), g.current_user.get("role") == "admin"


def _username(cursor, user_id):
    cursor.execute("SELECT username FROM `user` WHERE user_id = %s", (user_id,))
    row = cursor.fetchone()
    return row["username"] if row else None


def _to_frontend(cursor, row):
    kode_barang = row.get("kode_barang") or ""
    cursor.execute(
        """
        SELECT c.kode_pesan, c.pesan, c.waktu_kirim, c.nama_pengirim, u.username
        FROM chat c LEFT JOIN `user` u ON u.user_id = c.pengirim_id
        WHERE c.kode_percakapan = %s ORDER BY c.waktu_kirim, c.chat_id
        """,
        (row["kode_percakapan"],),
    )
    messages = [
        {"id": m["kode_pesan"], "senderId": m["username"], "senderName": m["nama_pengirim"] or "",
         "text": m["pesan"], "time": _iso(m["waktu_kirim"])}
        for m in cursor.fetchall()
    ]
    return {
        "id": row["kode_percakapan"],
        "itemId": int(kode_barang) if kode_barang.isdigit() else kode_barang,
        "product": json.loads(row["snapshot_barang"]) if row.get("snapshot_barang") else {},
        "buyerId": row.get("pembeli_username"),
        "buyerName": row.get("nama_pembeli") or "",
        "sellerId": row.get("penjual_username"),
        "sellerName": row.get("nama_penjual") or "",
        "messages": messages,
        "lastRead": json.loads(row["terakhir_dibaca"]) if row.get("terakhir_dibaca") else {},
        "createdAt": _iso(row.get("dibuat")),
        "updatedAt": _iso(row.get("diperbarui")),
    }


def _load(cursor, kode, lock=False):
    cursor.execute(SELECT_CONVS + " WHERE p.kode_percakapan = %s" + (" FOR UPDATE" if lock else ""), (kode,))
    return cursor.fetchone()


def _is_party(conv, me, is_admin):
    return is_admin or me in (conv["pembeli_id"], conv["penjual_id"])


@chats_bp.get("/api/conversations")
@token_required
def list_conversations():
    def work(connection, cursor):
        me, is_admin = _me()
        if is_admin:
            cursor.execute(SELECT_CONVS + " ORDER BY p.diperbarui DESC")
        else:
            cursor.execute(SELECT_CONVS + " WHERE p.pembeli_id = %s OR p.penjual_id = %s ORDER BY p.diperbarui DESC", (me, me))
        rows = cursor.fetchall()
        return jsonify({"status": "success", "data": [_to_frontend(cursor, r) for r in rows]})
    return _with_db(work)


@chats_bp.put("/api/conversations/<path:kode>")
@token_required
def save_conversation(kode):
    """Buat percakapan (oleh pembeli) atau perbarui snapshot barang (oleh pihak percakapan)."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")
    if len(kode) > 80:
        return _error("ID percakapan terlalu panjang")

    def work(connection, cursor):
        me, is_admin = _me()
        existing = _load(cursor, kode, lock=True)
        product = body.get("product") if isinstance(body.get("product"), dict) else {}
        if existing:
            if not _is_party(existing, me, is_admin):
                return _error("Anda bukan pihak dalam percakapan ini", 403)
            cursor.execute(
                "UPDATE percakapan SET snapshot_barang = %s, diperbarui = %s WHERE kode_percakapan = %s",
                (json.dumps(product), _parse_time(body.get("updatedAt")) or datetime.utcnow(), kode),
            )
        else:
            pembeli_id = _user_id(cursor, body.get("buyerId"))
            if not (is_admin or me == pembeli_id):
                return _error("Percakapan hanya bisa dimulai oleh pembeli", 403)
            barang = _barang(cursor, body.get("itemId"))
            penjual_id = _user_id(cursor, body.get("sellerId")) or (barang["pemilik_id"] if barang else None)
            cursor.execute(
                """
                INSERT INTO percakapan (kode_percakapan, kode_barang, barang_id, snapshot_barang,
                    pembeli_id, nama_pembeli, penjual_id, nama_penjual, terakhir_dibaca, dibuat, diperbarui)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (kode, str(body.get("itemId")), barang["barang_id"] if barang else None, json.dumps(product),
                 pembeli_id, (body.get("buyerName") or "")[:100], penjual_id, (body.get("sellerName") or "")[:100],
                 json.dumps(body.get("lastRead") or {}),
                 _parse_time(body.get("createdAt")) or datetime.utcnow(),
                 _parse_time(body.get("updatedAt")) or datetime.utcnow()),
            )
        connection.commit()
        return jsonify({"status": "success", "data": _to_frontend(cursor, _load(cursor, kode))}), (200 if existing else 201)
    return _with_db(work)


@chats_bp.post("/api/conversations/<path:kode>/messages")
@token_required
def add_message(kode):
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")
    text = (body.get("text") or "").strip()
    msg_id = str(body.get("id") or "")
    if not text or not msg_id or len(msg_id) > 60:
        return _error("Pesan tidak valid")

    def work(connection, cursor):
        me, is_admin = _me()
        conv = _load(cursor, kode, lock=True)
        if not conv:
            return _error("Percakapan tidak ditemukan", 404)
        if not _is_party(conv, me, is_admin):
            return _error("Anda bukan pihak dalam percakapan ini", 403)
        cursor.execute("SELECT 1 FROM chat WHERE kode_pesan = %s", (msg_id,))
        if not cursor.fetchone():  # dikirim ulang (mis. setelah server mati) → abaikan duplikat
            time = _parse_time(body.get("time")) or datetime.utcnow()
            penerima = conv["penjual_id"] if me == conv["pembeli_id"] else conv["pembeli_id"]
            cursor.execute(
                """
                INSERT INTO chat (kode_pesan, kode_percakapan, pengirim_id, nama_pengirim, penerima_id, pesan, waktu_kirim)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (msg_id, kode, me, (body.get("senderName") or "")[:100], penerima, text, time),
            )
            # Pengirim otomatis dianggap sudah membaca percakapannya
            last_read = json.loads(conv["terakhir_dibaca"] or "{}")
            username = _username(cursor, me)
            if username:
                last_read[username] = _iso(time)
            cursor.execute(
                "UPDATE percakapan SET diperbarui = %s, terakhir_dibaca = %s WHERE kode_percakapan = %s",
                (time, json.dumps(last_read), kode),
            )
        connection.commit()
        return jsonify({"status": "success", "data": _to_frontend(cursor, _load(cursor, kode))}), 201
    return _with_db(work)


@chats_bp.post("/api/conversations/<path:kode>/read")
@token_required
def mark_read(kode):
    body = request.get_json(silent=True) or {}

    def work(connection, cursor):
        me, is_admin = _me()
        conv = _load(cursor, kode, lock=True)
        if not conv:
            return _error("Percakapan tidak ditemukan", 404)
        if not _is_party(conv, me, is_admin):
            return _error("Anda bukan pihak dalam percakapan ini", 403)
        username = _username(cursor, me)
        last_read = json.loads(conv["terakhir_dibaca"] or "{}")
        when = body.get("time") or _iso(datetime.utcnow())
        if username and (not last_read.get(username) or last_read[username] < when):
            last_read[username] = when
            cursor.execute("UPDATE percakapan SET terakhir_dibaca = %s WHERE kode_percakapan = %s",
                           (json.dumps(last_read), kode))
            connection.commit()
        return jsonify({"status": "success", "data": {"lastRead": last_read}})
    return _with_db(work)
