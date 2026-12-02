import os
import logging
from datetime import datetime, timedelta, timezone
import uuid
import jwt
from flask import Blueprint, jsonify, request, g
from routes.auth_utils import token_required
import requests
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from werkzeug.security import (
    check_password_hash,
    generate_password_hash,
)

from database import get_db_connection


auth_bp = Blueprint("auth", __name__)
logger = logging.getLogger(__name__)


def create_access_token(account_id, email, role, account_type):
    secret = os.getenv("JWT_SECRET_KEY")

    if not secret:
        raise RuntimeError("JWT_SECRET_KEY belum dikonfigurasi")

    try:
        minutes = int(os.getenv("JWT_ACCESS_TOKEN_MINUTES", "15"))
    except ValueError as exc:
        raise RuntimeError(
            "JWT_ACCESS_TOKEN_MINUTES harus berupa angka"
        ) from exc

    if minutes < 1:
        raise RuntimeError(
            "JWT_ACCESS_TOKEN_MINUTES minimal 1"
        )

    now = datetime.now(timezone.utc)

    payload = {
        "sub": str(account_id),
        "email": email,
        "role": role,
        "account_type": account_type,
        "iat": now,
        "exp": now + timedelta(minutes=minutes),
        "jti": str(uuid.uuid4()),
    }

    return jwt.encode(payload, secret, algorithm="HS256")


@auth_bp.post("/api/auth/register")
def register():
    body = request.get_json(silent=True)

    if not isinstance(body, dict):
        return jsonify({
            "status": "error",
            "message": "Request harus berupa JSON",
        }), 400

    nama = body.get("nama")
    email = body.get("email")
    username = body.get("username")
    password = body.get("password")
    no_hp = body.get("no_hp")
    alamat = body.get("alamat")

    # Frontend mengizinkan daftar dengan username saja (tanpa email):
    # buat email pengganti agar kolom email (NOT NULL, UNIQUE) tetap terisi.
    if isinstance(username, str) and username.strip() and not (isinstance(email, str) and email.strip()):
        email = f"{username.strip().lower()}@pengguna.trademe.local"

    if not all(
        isinstance(value, str) and value.strip()
        for value in (nama, email, password)
    ):
        return jsonify({
            "status": "error",
            "message": "Nama, email, dan password wajib diisi",
        }), 400

    nama = nama.strip()
    email = email.strip().lower()
    username = (username.strip().lower() if isinstance(username, str) and username.strip()
                else email.split("@")[0])
    if len(username) < 3 or len(username) > 50:
        return jsonify({
            "status": "error",
            "message": "Username harus terdiri dari 3–50 karakter",
        }), 400

    if len(nama) > 100:
        return jsonify({
            "status": "error",
            "message": "Nama maksimal 100 karakter",
        }), 400

    if len(email) > 100 or "@" not in email:
        return jsonify({
            "status": "error",
            "message": "Format email tidak valid",
        }), 400

    if len(password) < 8 or len(password) > 128:
        return jsonify({
            "status": "error",
            "message": "Password harus terdiri dari 8–128 karakter",
        }), 400

    if no_hp is not None:
        if not isinstance(no_hp, str) or len(no_hp.strip()) > 20:
            return jsonify({
                "status": "error",
                "message": "Nomor HP tidak valid",
            }), 400
        no_hp = no_hp.strip() or None

    if alamat is not None:
        if not isinstance(alamat, str):
            return jsonify({
                "status": "error",
                "message": "Alamat harus berupa teks",
            }), 400
        alamat = alamat.strip() or None

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            "SELECT user_id FROM `user` WHERE email = %s OR username = %s",
            (email, username),
        )
        if cursor.fetchone():
            return jsonify({
                "status": "error",
                "message": "Email atau username ini sudah terdaftar. Silakan langsung masuk.",
            }), 409

        cursor.execute(
            "SELECT admin_id FROM `admin` WHERE email = %s",
            (email,),
        )
        if cursor.fetchone():
            return jsonify({
                "status": "error",
                "message": "Email sudah terdaftar",
            }), 409

        password_hash = generate_password_hash(password)

        cursor.execute(
            """
            INSERT INTO `user`
                (username, nama, email, password, password_lihat, no_hp, alamat, role)
            VALUES (%s, %s, %s, %s, %s, %s, %s, 'pengguna')
            """,
            # password_lihat: salinan untuk Panel Admin (permintaan tim, lihat 14_lihat_password.sql)
            (username, nama, email, password_hash, password, no_hp, alamat),
        )

        user_id = cursor.lastrowid
        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Registrasi berhasil",
            "data": {
                "user_id": user_id,
                "username": username,
                "nama": nama,
                "email": email,
                "no_hp": no_hp,
                "alamat": alamat,
                "role": "pengguna",
            },
        }), 201

    except Exception:
        if connection is not None:
            connection.rollback()

        logger.exception("Registrasi gagal")

        return jsonify({
            "status": "error",
            "message": "Terjadi kesalahan saat registrasi",
        }), 500

    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None and connection.is_connected():
            connection.close()


@auth_bp.post("/api/auth/login")
def login():
    body = request.get_json(silent=True)

    if not isinstance(body, dict):
        return jsonify({
            "status": "error",
            "message": "Request harus berupa JSON",
        }), 400

    email = body.get("email")
    password = body.get("password")

    if not all(
        isinstance(value, str) and value.strip()
        for value in (email, password)
    ):
        return jsonify({
            "status": "error",
            "message": "Email dan password wajib diisi",
        }), 400

    # Field "email" boleh berisi email atau username (sama seperti form login frontend)
    email = email.strip().lower()

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT user_id AS account_id, nama AS nama_akun,
                   email, password, role, username, status,
                   no_hp, alamat, foto_profil, tanggal_daftar
            FROM `user`
            WHERE email = %s OR username = %s
            """,
            (email, email),
        )
        account = cursor.fetchone()
        account_type = "user"

        # Jika bukan pengguna, periksa tabel admin.
        if account is None:
            cursor.execute(
                """
                SELECT admin_id AS account_id,
                       nama_admin AS nama_akun,
                       email, password
                FROM `admin`
                WHERE email = %s
                """,
                (email,),
            )
            account = cursor.fetchone()
            account_type = "admin"

        if account is None:
            # code dipakai frontend untuk menawarkan "buat akun"
            return jsonify({
                "status": "error",
                "code": "not_found",
                "message": "Akun belum terdaftar",
            }), 401

        try:
            password_valid = check_password_hash(
                account["password"],
                password,
            )
        except (ValueError, TypeError):
            password_valid = False

        if not password_valid:
            return jsonify({
                "status": "error",
                "message": "Email atau password salah",
            }), 401

        if account.get("status") == "Nonaktif":
            return jsonify({
                "status": "error",
                "code": "inactive",
                "message": "Akun Anda sedang dinonaktifkan. Silakan hubungi admin TradeMe.",
            }), 403

        role = (
            account["role"]
            if account_type == "user"
            else "admin"
        )

        token = create_access_token(
            account["account_id"],
            account["email"],
            role,
            account_type,
        )

        return jsonify({
            "status": "success",
            "message": "Login berhasil",
            "access_token": token,
            "token_type": "Bearer",
            "expires_in": int(
                os.getenv("JWT_ACCESS_TOKEN_MINUTES", "15")
            ) * 60,
            "data": {
                "id": account["account_id"],
                "username": account.get("username"),
                "nama": account["nama_akun"],
                "email": account["email"],
                "role": role,
                "status": account.get("status") or "Aktif",
                "no_hp": account.get("no_hp"),
                "alamat": account.get("alamat"),
                "foto_profil": account.get("foto_profil"),
                "tanggal_daftar": (
                    account["tanggal_daftar"].isoformat()
                    if account.get("tanggal_daftar") else None
                ),
            },
        }), 200

    except Exception:
        logger.exception("Login gagal")

        return jsonify({
            "status": "error",
            "message": "Terjadi kesalahan saat login",
        }), 500

    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None and connection.is_connected():
            connection.close()


@auth_bp.get("/api/auth/me")
@token_required
def get_current_user():
    payload = g.current_user
    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        if payload.get("account_type") == "admin":
            cursor.execute(
                """
                SELECT admin_id AS id, nama_admin AS nama, email
                FROM `admin`
                WHERE admin_id = %s
                """,
                (int(payload["sub"]),),
            )
            account = cursor.fetchone()
            role = "admin"
        else:
            cursor.execute(
                """
                SELECT user_id AS id, nama, email, no_hp, alamat,
                       foto_profil, role
                FROM `user`
                WHERE user_id = %s
                """,
                (int(payload["sub"]),),
            )
            account = cursor.fetchone()
            role = account["role"] if account else None

        if not account:
            return jsonify({
                "status": "error",
                "message": "Akun tidak ditemukan",
            }), 401

        account["role"] = role

        return jsonify({
            "status": "success",
            "data": account,
        }), 200

    except Exception:
        logger.exception("Pemeriksaan akun gagal")
        return jsonify({
            "status": "error",
            "message": "Gagal mengambil data akun",
        }), 500

    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None and connection.is_connected():
            connection.close()


@auth_bp.post("/api/auth/logout")
@token_required
def logout():
    payload = g.current_user
    connection = None
    cursor = None

    try:
        expires_at = datetime.fromtimestamp(
            payload["exp"], tz=timezone.utc
        ).replace(tzinfo=None)

        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute(
            """
            INSERT IGNORE INTO token_blacklist (jti, expires_at)
            VALUES (%s, %s)
            """,
            (payload["jti"], expires_at),
        )
        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Logout berhasil",
        }), 200

    except Exception:
        if connection is not None:
            connection.rollback()

        logger.exception("Logout gagal")
        return jsonify({
            "status": "error",
            "message": "Logout gagal",
        }), 500

    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None and connection.is_connected():
            connection.close()


# ---------------------------------------------------------------------------
# POST endpoint – forgot password (request reset token)
# ---------------------------------------------------------------------------
@auth_bp.post('/api/auth/forgot-password')
def forgot_password():
    """
    Menerima email, membuat JWT reset token (berlaku 15 menit).
    Karena belum ada SMTP, link reset akan dicetak di console & response.
    """
    data = request.get_json(silent=True) or {}
    email = data.get('email', '').strip()
    
    if not email:
        return jsonify({"status": "error", "message": "Email wajib diisi"}), 400

    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        # Cari user berdasarkan email
        cursor.execute("SELECT user_id, email FROM user WHERE email = %s", (email,))
        user = cursor.fetchone()

        # Demi keamanan (anti user-enumeration), kita SELALU kembalikan 200 OK,
        # tapi token hanya digenerate jika email benar-benar ada.
        if user:
            now = datetime.now(timezone.utc)
            payload = {
                "sub": str(user['user_id']),
                "email": user['email'],
                "purpose": "reset_password",
                "jti": str(uuid.uuid4()),
                "iat": now,
                "exp": now + timedelta(minutes=15)
            }
            secret = os.getenv("JWT_SECRET_KEY")
            reset_token = jwt.encode(payload, secret, algorithm="HS256")
            
            # Simulasi kirim email: Print ke console server
            print(f"\n==================================================")
            print(f"LINK RESET PASSWORD UNTUK {email}:")
            print(f"Token: {reset_token}")
            print(f"Gunakan token ini di endpoint /api/auth/reset-password")
            print(f"==================================================\n")
            
            return jsonify({
                "status": "success",
                "message": "Jika email terdaftar, instruksi reset telah dikirim.",
                "data": {
                    "reset_token": reset_token  # Dikembalikan di response karena mode Dev
                }
            }), 200
        
        # Jika email tidak ada, return generik
        return jsonify({
            "status": "success",
            "message": "Jika email terdaftar, instruksi reset telah dikirim."
        }), 200

    except Exception as e:
        import logging
        logging.exception("Gagal memproses forgot password")
        return jsonify({"status": "error", "message": "Terjadi kesalahan sistem"}), 500
    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()


# ---------------------------------------------------------------------------
# POST endpoint – reset password (validate token and update password)
# ---------------------------------------------------------------------------
@auth_bp.post('/api/auth/reset-password')
def reset_password():
    """
    Menerima token reset dan password baru.
    Memvalidasi token JWT (purpose == 'reset_password', expiry, blacklist check).
    Mengupdate password di tabel user dan mem-blacklist token reset (one-time use).
    """
    data = request.get_json(silent=True) or {}
    token = data.get('token', '').strip()
    new_password = data.get('new_password', '').strip()

    if not token or not new_password:
        return jsonify({
            "status": "error",
            "message": "Token dan new_password wajib diisi"
        }), 400

    if len(new_password) < 8 or len(new_password) > 128:
        return jsonify({
            "status": "error",
            "message": "Password baru harus terdiri dari 8–128 karakter"
        }), 400

    secret = os.getenv("JWT_SECRET_KEY")
    if not secret:
        return jsonify({
            "status": "error",
            "message": "Konfigurasi autentikasi belum tersedia"
        }), 500

    # 1. Validasi token JWT
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        return jsonify({
            "status": "error",
            "message": "Token reset password telah kedaluwarsa"
        }), 400
    except jwt.InvalidTokenError:
        return jsonify({
            "status": "error",
            "message": "Token reset password tidak valid"
        }), 400

    # 2. Validasi purpose token
    if payload.get("purpose") != "reset_password":
        return jsonify({
            "status": "error",
            "message": "Token tidak valid untuk reset password"
        }), 400

    jti = payload.get("jti")
    user_id = payload.get("sub")

    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        # 3. Cegah replay attack (cek apakah token sudah pernah dipakai)
        if jti:
            cursor.execute("SELECT jti FROM token_blacklist WHERE jti = %s", (jti,))
            if cursor.fetchone():
                return jsonify({
                    "status": "error",
                    "message": "Token reset password sudah pernah digunakan"
                }), 400

        # 4. Pastikan user ada di database
        cursor.execute("SELECT user_id, email FROM user WHERE user_id = %s", (user_id,))
        user = cursor.fetchone()
        if not user:
            return jsonify({
                "status": "error",
                "message": "Akun tidak ditemukan"
            }), 404

        # 5. Update password dengan hash baru
        new_password_hash = generate_password_hash(new_password)
        cursor.execute("UPDATE user SET password = %s WHERE user_id = %s", (new_password_hash, user_id))

        # 6. Masukkan jti ke token_blacklist (one-time use)
        if jti and "exp" in payload:
            expires_at = datetime.fromtimestamp(payload["exp"], tz=timezone.utc).replace(tzinfo=None)
            cursor.execute(
                "INSERT IGNORE INTO token_blacklist (jti, expires_at) VALUES (%s, %s)",
                (jti, expires_at)
            )

        connection.commit()

        return jsonify({
            "status": "success",
            "message": "Password berhasil direset. Silakan login kembali dengan password baru."
        }), 200

    except Exception as e:
        if connection:
            connection.rollback()
        import logging
        logging.exception("Gagal mereset password")
        return jsonify({
            "status": "error",
            "message": "Terjadi kesalahan sistem saat mereset password"
        }), 500
    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()

# ---------------------------------------------------------------------------
# POST /api/auth/google – Login atau Register via Google OAuth
# ---------------------------------------------------------------------------
@auth_bp.post("/api/auth/google")
def google_auth():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"status": "error", "message": "Request harus berupa JSON"}), 400

    token = body.get("token")
    if not token or not isinstance(token, str):
        return jsonify({"status": "error", "message": "Token Google wajib disertakan"}), 400

    try:
        idinfo = id_token.verify_oauth2_token(token, google_requests.Request())
        email = idinfo.get("email")
        if not email:
            return jsonify({"status": "error", "message": "Email tidak ditemukan dalam token Google"}), 400
        
        email = email.strip().lower()
        nama = idinfo.get("name") or email.split("@")[0]
        google_id = idinfo.get("sub")
    except ValueError:
        return jsonify({"status": "error", "message": "Token Google tidak valid"}), 401
    except Exception as e:
        logger.exception("Verifikasi token Google gagal")
        return jsonify({"status": "error", "message": f"Verifikasi Google gagal: {str(e)}"}), 401

    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT user_id, nama, email, role, google_id, provider
            FROM `user`
            WHERE google_id = %s OR email = %s
            LIMIT 1
            """,
            (google_id, email),
        )
        user = cursor.fetchone()

        if user:
            if not user.get("google_id") and google_id:
                cursor.execute(
                    "UPDATE `user` SET google_id = %s, provider = 'google' WHERE user_id = %s",
                    (google_id, user["user_id"])
                )
                connection.commit()
            user_id = user["user_id"]
            user_name = user["nama"]
            user_role = user["role"]
        else:
            dummy_password_hash = generate_password_hash(uuid.uuid4().hex)
            cursor.execute(
                """
                INSERT INTO `user` (nama, email, password, role, google_id, provider)
                VALUES (%s, %s, %s, 'pengguna', %s, 'google')
                """,
                (nama, email, dummy_password_hash, google_id),
            )
            user_id = cursor.lastrowid
            connection.commit()
            user_name = nama
            user_role = "pengguna"

        token_jwt = create_access_token(
            user_id,
            email,
            user_role,
            "user",
        )

        return jsonify({
            "status": "success",
            "message": "Login Google berhasil",
            "access_token": token_jwt,
            "token_type": "Bearer",
            "expires_in": int(os.getenv("JWT_ACCESS_TOKEN_MINUTES", "15")) * 60,
            "data": {
                "id": user_id,
                "nama": user_name,
                "email": email,
                "role": user_role,
            },
        }), 200

    except Exception:
        if connection:
            connection.rollback()
        logger.exception("Gagal memproses autentikasi Google")
        return jsonify({
            "status": "error",
            "message": "Terjadi kesalahan sistem saat login dengan Google"
        }), 500
    finally:
        if cursor:
            cursor.close()
        if connection and connection.is_connected():
            connection.close()
