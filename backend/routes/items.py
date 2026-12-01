"""
Barang untuk frontend TradeMe (unggah, kurasi admin, beranda).

Bentuk JSON mengikuti data frontend (src/utils/adminStore.js):
  { id, kode, barang, pemilik, pemilikId, jenis, kurasi, kondisi, kategori, deskripsi,
    lokasi, penerima, tipePenerima, harga, nego, image, catatan, createdAt, lelang }

Route lama di barang.py tetap ada untuk modul lain; kolom yang dipakai route lama
(status_verifikasi, status_barang, tipe_transaksi, pemilik_id) ikut diisi di sini.
"""

import base64
import binascii
import json
import os
import uuid

from flask import Blueprint, current_app, g, jsonify, request

from database import get_db_connection
from routes.auth_utils import admin_required, token_required

items_bp = Blueprint("items", __name__)

JENIS = {"Jual": "jual", "Tukar": "tukar", "Lelang": "lelang", "Donasi": "donasi"}
KURASI = {"Menunggu", "Ditinjau", "Dilaporkan", "Disetujui", "Ditolak"}
# Status lama yang dibaca route lain
VERIFIKASI = {"Disetujui": "disetujui", "Ditolak": "ditolak"}
IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}

SELECT_ITEMS = """
    SELECT b.*, u.username AS pemilik_username, u.nama AS pemilik_nama_akun,
           k.nama_kategori
    FROM barang b
    LEFT JOIN `user` u ON u.user_id = b.pemilik_id
    LEFT JOIN kategori k ON k.kategori_id = b.kategori_id
"""


def _error(message, code=400):
    return jsonify({"status": "error", "message": message}), code


def _to_frontend(row):
    jenis = (row["tipe_transaksi"] or "jual").capitalize()
    if jenis == "Tukar":
        harga = row["ketentuan_tukar"] or ""
    elif jenis == "Donasi":
        harga = None
    else:
        harga = int(row["harga"]) if row["harga"] is not None else None
    lelang = row.get("lelang_info")
    if isinstance(lelang, (str, bytes)):
        lelang = json.loads(lelang)
    return {
        "id": row["barang_id"],
        "kode": row.get("kode_produk"),
        "barang": row["nama_barang"],
        "pemilik": row.get("nama_pemilik") or row.get("pemilik_nama_akun") or "",
        "pemilikId": row.get("pemilik_username"),
        "jenis": jenis,
        "kurasi": row["kurasi"],
        "kondisi": row["kondisi"] or "",
        "kategori": row.get("nama_kategori") or "",
        "deskripsi": row["deskripsi"] or "",
        "lokasi": row["lokasi"] or "",
        "penerima": row.get("penerima") or "",
        "tipePenerima": row.get("tipe_penerima"),
        "harga": harga,
        "nego": bool(row.get("bisa_nego")),
        "image": row["foto_barang"] or "",
        "catatan": row.get("catatan_kurasi") or "",
        "createdAt": row["created_at"].isoformat() if row.get("created_at") else None,
        "lelang": lelang,
    }


def _save_image(value):
    """Data URL → file di uploads/barang. Path biasa (/images/..., /uploads/...) dikembalikan apa adanya."""
    if not value:
        return None
    if not isinstance(value, str):
        raise ValueError("Foto tidak valid")
    if not value.startswith("data:"):
        if len(value) > 255:
            raise ValueError("Path foto terlalu panjang")
        return value
    try:
        header, b64 = value.split(",", 1)
        mime = header[5:].split(";")[0]
        ext = IMAGE_TYPES[mime]
        raw = base64.b64decode(b64, validate=True)
    except (ValueError, KeyError, binascii.Error):
        raise ValueError("Format foto harus JPG, PNG, atau WEBP")
    upload_dir = os.path.join(current_app.root_path, "uploads", "barang")
    os.makedirs(upload_dir, exist_ok=True)
    filename = uuid.uuid4().hex + ext
    with open(os.path.join(upload_dir, filename), "wb") as f:
        f.write(raw)
    return f"/uploads/barang/{filename}"


def _kategori_id(cursor, nama):
    """Kategori dari frontend berupa teks; buat baru bila belum ada."""
    nama = (nama or "").strip()
    if not nama:
        return None
    cursor.execute("SELECT kategori_id FROM kategori WHERE LOWER(nama_kategori) = LOWER(%s)", (nama,))
    row = cursor.fetchone()
    if row:
        return row["kategori_id"]
    cursor.execute("INSERT INTO kategori (nama_kategori) VALUES (%s)", (nama[:50],))
    return cursor.lastrowid


def _columns_from_body(body, cursor, partial=False):
    """Terjemahkan field frontend → kolom tabel barang. partial=True untuk edit."""
    cols = {}

    def has(key):
        return key in body or not partial

    if has("barang"):
        nama = (body.get("barang") or "").strip()
        if not nama:
            raise ValueError("Nama barang wajib diisi")
        cols["nama_barang"] = nama[:150]
    if has("jenis"):
        jenis = body.get("jenis")
        if jenis not in JENIS:
            raise ValueError("Jenis barang tidak valid")
        cols["tipe_transaksi"] = JENIS[jenis]
    if has("kurasi"):
        kurasi = body.get("kurasi") or "Menunggu"
        if kurasi not in KURASI:
            raise ValueError("Status kurasi tidak valid")
        cols["kurasi"] = kurasi
        cols["status_verifikasi"] = VERIFIKASI.get(kurasi, "pending")
        cols["status_barang"] = "tersedia" if kurasi == "Disetujui" else "pending"
    for key, col, limit in (
        ("kondisi", "kondisi", 50), ("deskripsi", "deskripsi", None), ("lokasi", "lokasi", 255),
        ("penerima", "penerima", 150), ("tipePenerima", "tipe_penerima", 20),
        ("catatan", "catatan_kurasi", None),
    ):
        if key in body:
            value = body.get(key)
            value = value.strip() if isinstance(value, str) else value
            cols[col] = (value[:limit] if limit and isinstance(value, str) else value) or None
    if "kategori" in body:
        cols["kategori_id"] = _kategori_id(cursor, body.get("kategori"))
    if "harga" in body:
        jenis = body.get("jenis") or ""
        harga = body.get("harga")
        if jenis == "Tukar" or (isinstance(harga, str) and not harga.replace(".", "").isdigit()):
            cols["ketentuan_tukar"] = harga or None
            cols["harga"] = None
        elif harga in (None, ""):
            cols["harga"] = None
        else:
            try:
                cols["harga"] = float(str(harga).replace(".", ""))
            except ValueError:
                raise ValueError("Harga tidak valid")
            if cols["harga"] < 0:
                raise ValueError("Harga tidak valid")
    if "nego" in body:
        cols["bisa_nego"] = 1 if body.get("nego") else 0
    if "image" in body:
        cols["foto_barang"] = _save_image(body.get("image"))
    if "lelang" in body:
        cols["lelang_info"] = json.dumps(body["lelang"]) if body.get("lelang") is not None else None
    return cols


def _fetch_item(cursor, barang_id):
    cursor.execute(SELECT_ITEMS + " WHERE b.barang_id = %s", (barang_id,))
    row = cursor.fetchone()
    return _to_frontend(row) if row else None


def _with_db(work):
    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)
        return work(connection, cursor)
    except ValueError as exc:
        if connection is not None:
            connection.rollback()
        return _error(str(exc))
    except Exception:
        if connection is not None:
            connection.rollback()
        current_app.logger.exception("Operasi barang gagal")
        return _error("Terjadi kesalahan pada server", 500)
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None and connection.is_connected():
            connection.close()


def _insert(connection, cursor, cols):
    names = ", ".join(f"`{c}`" for c in cols)
    marks = ", ".join(["%s"] * len(cols))
    cursor.execute(f"INSERT INTO barang ({names}) VALUES ({marks})", list(cols.values()))
    barang_id = cursor.lastrowid
    connection.commit()
    return jsonify({"status": "success", "data": _fetch_item(cursor, barang_id)}), 201


@items_bp.get("/api/items")
def list_items():
    """Semua barang (frontend menyaring sendiri: beranda, profil, panel admin)."""
    def work(connection, cursor):
        cursor.execute(SELECT_ITEMS + " ORDER BY b.created_at DESC, b.barang_id DESC")
        return jsonify({"status": "success", "data": [_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@items_bp.post("/api/items")
@token_required
def create_item():
    """Unggah barang oleh pengguna; selalu masuk antrean kurasi."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")
    if g.current_user.get("account_type") != "user":
        return _error("Hanya akun pengguna yang dapat mengunggah barang", 403)

    def work(connection, cursor):
        cols = _columns_from_body({**body, "kurasi": "Menunggu", "catatan": ""}, cursor)
        cols["pemilik_id"] = int(g.current_user["sub"])
        cols["nama_pemilik"] = None  # pakai nama akun
        return _insert(connection, cursor, cols)
    return _with_db(work)


@items_bp.post("/api/admin/items")
@admin_required
def admin_create_item():
    """Admin menambah barang atas nama pemilik (nama bebas, seperti form Panel Admin)."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _error("Request harus berupa JSON")

    def work(connection, cursor):
        pemilik = (body.get("pemilik") or "").strip()
        if not pemilik:
            raise ValueError("Nama pemilik wajib diisi")
        cols = _columns_from_body(body, cursor)
        cols["nama_pemilik"] = pemilik[:100]
        return _insert(connection, cursor, cols)
    return _with_db(work)


@items_bp.put("/api/admin/items/<int:barang_id>")
@admin_required
def admin_update_item(barang_id):
    """Edit data / kurasi / catatan oleh admin. Hanya field yang dikirim yang berubah."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not body:
        return _error("Request harus berupa JSON")

    def work(connection, cursor):
        cursor.execute("SELECT barang_id, tipe_transaksi FROM barang WHERE barang_id = %s FOR UPDATE", (barang_id,))
        current = cursor.fetchone()
        if not current:
            return _error("Barang tidak ditemukan", 404)
        patch = dict(body)
        if "harga" in patch and "jenis" not in patch:
            patch["jenis"] = current["tipe_transaksi"].capitalize()
        cols = _columns_from_body(patch, cursor, partial=True)
        if "pemilik" in body and (body.get("pemilik") or "").strip():
            cols["nama_pemilik"] = body["pemilik"].strip()[:100]
        if cols:
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE barang SET {assignments} WHERE barang_id = %s", [*cols.values(), barang_id])
            connection.commit()
        return jsonify({"status": "success", "data": _fetch_item(cursor, barang_id)})
    return _with_db(work)


@items_bp.delete("/api/admin/items/<int:barang_id>")
@admin_required
def admin_delete_item(barang_id):
    def work(connection, cursor):
        cursor.execute("DELETE FROM barang WHERE barang_id = %s", (barang_id,))
        connection.commit()
        if cursor.rowcount == 0:
            return _error("Barang tidak ditemukan", 404)
        return jsonify({"status": "success", "message": "Barang dihapus"})
    return _with_db(work)
