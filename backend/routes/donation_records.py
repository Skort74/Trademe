"""
Yayasan mitra & pengajuan penerima donasi untuk frontend TradeMe
(src/utils/adminStore.js → foundations, recipientApplications).

  GET    /api/foundations                semua yayasan (pengguna login)
  PUT    /api/foundations/<id>           buat/perbarui (admin)
  DELETE /api/foundations/<id>           hapus (admin)
  GET    /api/recipient-applications      admin: semua; pengguna: miliknya + yang disetujui
  PUT    /api/recipient-applications/<id> buat (pengguna, atas nama sendiri) / verifikasi (admin)

ID dibuat frontend ("YYS-...", "PNR-..."). Field di luar kolom disimpan di data_tambahan.
Tabel lama dipakai (yayasan_mitra, pengajuan_donasi); kolom lama ikut diisi.
"""

import json

from flask import Blueprint, g, jsonify, request

from routes.auth_utils import admin_required, token_required
from routes.items import _error, _with_db
from routes.orders import _iso, _parse_time, _user_id

donation_records_bp = Blueprint("donation_records", __name__)


def _with_times(record, row):
    """createdAt/updatedAt hanya bila ada (data awal frontend tidak punya tanggal)."""
    if row.get("dibuat"):
        record["createdAt"] = _iso(row["dibuat"])
    if row.get("diperbarui"):
        record["updatedAt"] = _iso(row["diperbarui"])
    return record


# ── Yayasan ──────────────────────────────────────────────────────────────────
YAYASAN_TEKS = {"name": ("nama_yayasan", 150), "description": ("deskripsi", None), "location": ("alamat", None),
                "contact": ("kontak", 50), "image": ("logo", 500), "needs": ("kebutuhan", None),
                "source": ("sumber", 40), "applicationId": ("kode_pengajuan", 40)}


def _yayasan_to_frontend(row):
    record = json.loads(row["data_tambahan"]) if row.get("data_tambahan") else {}
    for field, (col, _) in YAYASAN_TEKS.items():
        if row.get(col) is not None:
            record[field] = row[col]
    record.update({
        "id": row["kode_yayasan"],
        "status": "Aktif" if row["status_aktif"] == "aktif" else "Nonaktif",
    })
    return _with_times(record, row)


def _yayasan_columns(body):
    if not (body.get("name") or "").strip():
        raise ValueError("Nama yayasan wajib diisi")
    cols = {
        "status_aktif": "nonaktif" if body.get("status") == "Nonaktif" else "aktif",
        "dibuat": _parse_time(body.get("createdAt")),
        "diperbarui": _parse_time(body.get("updatedAt")),
        "data_tambahan": json.dumps({k: v for k, v in body.items()
                                     if k not in YAYASAN_TEKS and k not in ("id", "status", "createdAt", "updatedAt")
                                     and not k.startswith("_")}),
    }
    for field, (col, limit) in YAYASAN_TEKS.items():
        value = body.get(field)
        cols[col] = value[:limit] if limit and isinstance(value, str) else value
    return cols


@donation_records_bp.get("/api/foundations")
@token_required
def list_foundations():
    def work(connection, cursor):
        cursor.execute("SELECT * FROM yayasan_mitra WHERE kode_yayasan IS NOT NULL ORDER BY dibuat DESC")
        return jsonify({"status": "success", "data": [_yayasan_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@donation_records_bp.put("/api/foundations/<kode>")
@admin_required
def save_foundation(kode):
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or len(kode) > 40:
        return _error("Data yayasan tidak valid")

    def work(connection, cursor):
        cols = _yayasan_columns(body)
        cursor.execute("SELECT yayasan_id FROM yayasan_mitra WHERE kode_yayasan = %s FOR UPDATE", (kode,))
        existing = cursor.fetchone()
        if existing:
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE yayasan_mitra SET {assignments} WHERE yayasan_id = %s", [*cols.values(), existing["yayasan_id"]])
        else:
            cols["kode_yayasan"] = kode
            names = ", ".join(f"`{c}`" for c in cols)
            cursor.execute(f"INSERT INTO yayasan_mitra ({names}) VALUES ({', '.join(['%s'] * len(cols))})", list(cols.values()))
        connection.commit()
        cursor.execute("SELECT * FROM yayasan_mitra WHERE kode_yayasan = %s", (kode,))
        return jsonify({"status": "success", "data": _yayasan_to_frontend(cursor.fetchone())}), (200 if existing else 201)
    return _with_db(work)


@donation_records_bp.delete("/api/foundations/<kode>")
@admin_required
def delete_foundation(kode):
    def work(connection, cursor):
        cursor.execute("DELETE FROM yayasan_mitra WHERE kode_yayasan = %s", (kode,))
        connection.commit()
        return jsonify({"status": "success", "message": "Yayasan dihapus"})
    return _with_db(work)


# ── Pengajuan penerima ───────────────────────────────────────────────────────
PENGAJUAN_TEKS = {"nama_lembaga": ("nama_lembaga", 150), "nama_penerima": ("nama_penerima", 150),
                  "lokasi": ("lokasi", 255), "alasan_kebutuhan": ("alasan_kebutuhan", None),
                  "applicantName": ("nama_pemohon", 100), "applicantEmail": ("email_pemohon", 100),
                  "adminNote": ("catatan_admin", None), "verifiedAt": ("diverifikasi", 40), "image": ("foto", 500)}
STATUS_PENGAJUAN = {"Menunggu", "Disetujui", "Ditolak"}

SELECT_PENGAJUAN = """
    SELECT p.*, u.username AS pemohon_username
    FROM pengajuan_donasi p LEFT JOIN `user` u ON u.user_id = p.user_id
    WHERE p.kode_pengajuan IS NOT NULL
"""


def _pengajuan_to_frontend(row):
    record = json.loads(row["data_tambahan"]) if row.get("data_tambahan") else {}
    for field, (col, _) in PENGAJUAN_TEKS.items():
        if row.get(col) is not None:
            record[field] = row[col]
    record.update({
        "id": row["kode_pengajuan"],
        "tipe_penerima": row["tipe_pemohon"],
        "status": row["status"],
    })
    _with_times(record, row)
    if row.get("dokumen"):
        record["dokumen"] = json.loads(row["dokumen"])
    if row.get("pemohon_username") or "applicantId" in record:
        record["applicantId"] = row.get("pemohon_username") or record.get("applicantId")
    return record


def _pengajuan_columns(cursor, body):
    status = body.get("status") or "Menunggu"
    if status not in STATUS_PENGAJUAN:
        raise ValueError("Status pengajuan tidak valid")
    tipe = body.get("tipe_penerima")
    if tipe not in ("perorangan", "yayasan"):
        raise ValueError("Tipe penerima tidak valid")
    dokumen = body.get("dokumen")
    handled = set(PENGAJUAN_TEKS) | {"id", "tipe_penerima", "status", "dokumen", "applicantId", "createdAt", "updatedAt"}
    cols = {
        "user_id": _user_id(cursor, body.get("applicantId")),
        "tipe_pemohon": tipe,
        "status": status,
        "dokumen": json.dumps(dokumen) if dokumen is not None else None,
        "dibuat": _parse_time(body.get("createdAt")),
        "diperbarui": _parse_time(body.get("updatedAt")),
        "data_tambahan": json.dumps({k: v for k, v in body.items() if k not in handled and not k.startswith("_")}),
    }
    for field, (col, limit) in PENGAJUAN_TEKS.items():
        value = body.get(field)
        cols[col] = value[:limit] if limit and isinstance(value, str) else value
    return cols


@donation_records_bp.get("/api/recipient-applications")
@token_required
def list_applications():
    def work(connection, cursor):
        if g.current_user.get("role") == "admin":
            cursor.execute(SELECT_PENGAJUAN + " ORDER BY p.dibuat DESC")
        else:
            cursor.execute(SELECT_PENGAJUAN + " AND (p.user_id = %s OR p.status = 'Disetujui') ORDER BY p.dibuat DESC",
                           (int(g.current_user["sub"]),))
        return jsonify({"status": "success", "data": [_pengajuan_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@donation_records_bp.put("/api/recipient-applications/<kode>")
@token_required
def save_application(kode):
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or len(kode) > 40:
        return _error("Data pengajuan tidak valid")

    def work(connection, cursor):
        me = int(g.current_user["sub"])
        is_admin = g.current_user.get("role") == "admin"
        cols = _pengajuan_columns(cursor, body)
        cursor.execute("SELECT pengajuan_id FROM pengajuan_donasi WHERE kode_pengajuan = %s FOR UPDATE", (kode,))
        existing = cursor.fetchone()
        if existing:
            if not is_admin:
                return _error("Hanya admin yang dapat memverifikasi pengajuan", 403)
            assignments = ", ".join(f"`{c}` = %s" for c in cols)
            cursor.execute(f"UPDATE pengajuan_donasi SET {assignments} WHERE pengajuan_id = %s", [*cols.values(), existing["pengajuan_id"]])
        else:
            if not is_admin:
                if cols["user_id"] != me:
                    return _error("Pengajuan hanya bisa dibuat atas nama sendiri", 403)
                cols["status"] = "Menunggu"  # pengguna tidak bisa menyetujui pengajuannya sendiri
            cols["kode_pengajuan"] = kode
            names = ", ".join(f"`{c}`" for c in cols)
            cursor.execute(f"INSERT INTO pengajuan_donasi ({names}) VALUES ({', '.join(['%s'] * len(cols))})", list(cols.values()))
        connection.commit()
        cursor.execute(SELECT_PENGAJUAN + " AND p.kode_pengajuan = %s", (kode,))
        return jsonify({"status": "success", "data": _pengajuan_to_frontend(cursor.fetchone())}), (200 if existing else 201)
    return _with_db(work)
