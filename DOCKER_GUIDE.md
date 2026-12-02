# 🐳 Docker Setup Guide - TradeMe Backend

## Menjalankan Aplikasi Lengkap (untuk tim)

Setelah `git pull`:

```bash
docker compose up -d --build   # database + backend (localhost:5001)
npm install                    # hanya bila package.json berubah
npm start                      # frontend (localhost:3000)
```

Tidak perlu file `.env`: semua pengaturan backend ada di `docker-compose.yml`.

### Setelah pull yang mengubah folder `database/`
Skema hanya dibaca saat database pertama kali dibuat, jadi reset sekali:

```bash
docker compose down -v
docker compose up -d --build
```

File di `database/` dijalankan berurutan sesuai nomor (`01_`, `02_`, ...).
`04_akun.sql` berisi akun hasil uji (admin, budi, siti, fandi, dll.).

### Bila muncul "container name ... is already in use"
Ada container lama bernama sama dari salinan proyek lain. Hapus containernya (data di volume tetap aman):

```bash
docker rm -f trademe_db trademe_backend
```

---

## Prerequisites
- Docker Desktop installed
- Docker Compose installed

## Quick Start

### 1. Build dan Jalankan Containers
```bash
docker-compose up --build
```
### 2. Akses Aplikasi

Backend API: http://localhost:5001
Health Check: http://localhost:5001/api/health
Swagger UI: http://localhost:5001/apidocs
### 3. Stop Containers

```bash
docker-compose down
```
### 4. Stop dan Hapus Volume (Reset Database)

```bash
docker-compose down -v
```
Database Access

```bash
# Masuk ke MySQL container
docker exec -it trademe_db mysql -u trademe_user -p

# Password: trademe_password123
```
Logs

```bash
# Lihat semua logs
docker-compose logs -f

# Lihat log backend saja
docker-compose logs -f backend

# Lihat log database saja
docker-compose logs -f db
```
Environment Variables

Copy backend/.env.example ke backend/.env dan sesuaikan untuk konfigurasi lokal:

```bash
cp backend/.env.example backend/.env
```
Troubleshooting

Port Already in Use

Jika port 5001 atau 3306 sudah terpakai, edit docker-compose.yml dan ubah port mapping.
Database Connection Error

Tunggu beberapa detik hingga MySQL selesai initialize. Cek dengan:

```bash
docker-compose logs db
```
Rebuild After Code Changes

```bash
docker-compose up --build backend
```
Production Deployment

⚠️ Untuk production, GANTI semua password dan secret key di docker-compose.yml!

