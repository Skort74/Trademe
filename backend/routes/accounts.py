"""
Panel Admin → Pengguna (frontend: src/admin/AdminPengguna.jsx).

  GET    /api/admin/accounts                       daftar akun (bentuk sama dengan frontend)
  PATCH  /api/admin/accounts/<username>            { status: "Aktif" | "Nonaktif" }
  DELETE /api/admin/accounts/<username>            hapus akun
  POST   /api/admin/accounts/<username>/password   { password } atur ulang password
  POST   /api/auth/request-reset                   { identifier } lupa password (tanpa login)

Akun admin tidak bisa diubah dari sini (sama seperti di frontend).
Hapus = status "Dihapus": barang/transaksi/chat yang merujuk akun tetap utuh, akun tidak bisa
login & tidak tampil, email/username dibebaskan agar bisa dipakai mendaftar lagi.
"""

from flask import Blueprint, jsonify, request
from werkzeug.security import generate_password_hash

from routes.auth_utils import admin_required
from routes.items import _error, _with_db

accounts_bp = Blueprint("accounts", __name__)


def _to_frontend(row):
    return {
        "id": row["user_id"],
        "username": row["username"],
        "fullName": row["nama"],
        "email": row["email"],
        "role": "admin" if row["role"] == "admin" else "user",
        "status": row["status"],
        "phone": row.get("no_hp") or "",
        "location": row.get("alamat") or "",
        "profilePhoto": row.get("foto_profil") or "",
        "createdAt": row["tanggal_daftar"].isoformat() + "Z" if row.get("tanggal_daftar") else None,
        "resetRequestedAt": row["minta_reset"].isoformat() + "Z" if row.get("minta_reset") else None,
        # Salinan password untuk ditampilkan admin (endpoint ini khusus admin)
        "password": row.get("password_lihat") or "",
    }


def _target(cursor, username):
    cursor.execute("SELECT * FROM `user` WHERE username = %s AND status <> 'Dihapus' FOR UPDATE", (username,))
    user = cursor.fetchone()
    if not user:
        return None, _error("Akun tidak ditemukan", 404)
    if user["role"] == "admin":
        return None, _error("Akun admin tidak bisa diubah dari sini", 403)
    return user, None


@accounts_bp.get("/api/admin/accounts")
@admin_required
def list_accounts():
    def work(connection, cursor):
        cursor.execute("SELECT * FROM `user` WHERE status <> 'Dihapus' ORDER BY user_id")
        return jsonify({"status": "success", "data": [_to_frontend(r) for r in cursor.fetchall()]})
    return _with_db(work)


@accounts_bp.patch("/api/admin/accounts/<username>")
@admin_required
def update_account(username):
    body = request.get_json(silent=True) or {}
    status = body.get("status")
    if status not in ("Aktif", "Nonaktif"):
        return _error("Status harus Aktif atau Nonaktif")

    def work(connection, cursor):
        user, err = _target(cursor, username)
        if err:
            return err
        cursor.execute("UPDATE `user` SET status = %s WHERE user_id = %s", (status, user["user_id"]))
        connection.commit()
        return jsonify({"status": "success", "data": _to_frontend({**user, "status": status})})
    return _with_db(work)


@accounts_bp.delete("/api/admin/accounts/<username>")
@admin_required
def delete_account(username):
    def work(connection, cursor):
        user, err = _target(cursor, username)
        if err:
            return err
        cursor.execute(
            "UPDATE `user` SET status = 'Dihapus', username = NULL, email = %s WHERE user_id = %s",
            (f"dihapus-{user['user_id']}@akun-dihapus.trademe.local", user["user_id"]),
        )
        connection.commit()
        return jsonify({"status": "success", "message": "Akun dihapus"})
    return _with_db(work)


@accounts_bp.post("/api/admin/accounts/<username>/password")
@admin_required
def reset_password(username):
    body = request.get_json(silent=True) or {}
    password = body.get("password")
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return _error("Password harus terdiri dari 8–128 karakter")

    def work(connection, cursor):
        user, err = _target(cursor, username)
        if err:
            return err
        cursor.execute("UPDATE `user` SET password = %s, password_lihat = %s, minta_reset = NULL WHERE user_id = %s",
                       (generate_password_hash(password), password, user["user_id"]))
        connection.commit()
        return jsonify({"status": "success", "message": "Password berhasil diatur ulang"})
    return _with_db(work)


@accounts_bp.post("/api/auth/request-reset")
def request_reset():
    """Catat permintaan atur ulang password. Jawaban selalu sama agar tidak membocorkan akun terdaftar."""
    body = request.get_json(silent=True) or {}
    identifier = (body.get("identifier") or "").strip().lower()
    if not identifier or len(identifier) > 100:
        return _error("Masukkan email atau username")

    def work(connection, cursor):
        cursor.execute(
            "UPDATE `user` SET minta_reset = UTC_TIMESTAMP() "
            "WHERE (email = %s OR username = %s) AND status <> 'Dihapus' AND role <> 'admin'",
            (identifier, identifier),
        )
        connection.commit()
        return jsonify({"status": "success", "message": "Permintaan diteruskan ke admin"})
    return _with_db(work)
