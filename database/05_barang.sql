-- =============================================================================
-- 05_barang.sql
-- Kolom barang yang dibutuhkan frontend (kurasi 5 status, catatan admin, bisa nego,
-- penerima donasi, pengaturan lelang, nama pemilik untuk barang tambahan admin) +
-- kategori sesuai form unggah + barang bawaan beranda + barang hasil uji tim.
-- Route lama (barang.py, transaksi.py, dll.) tetap memakai status_verifikasi/status_barang.
-- =============================================================================

ALTER TABLE `barang`
  MODIFY `pemilik_id` int NULL,
  MODIFY `kategori_id` int NULL,
  ADD COLUMN `kode_produk` int NULL AFTER `barang_id`,
  ADD COLUMN `nama_pemilik` varchar(100) NULL AFTER `pemilik_id`,
  ADD COLUMN `status_verifikasi` enum('pending','disetujui','ditolak') NOT NULL DEFAULT 'pending' AFTER `status_barang`,
  ADD COLUMN `kurasi` enum('Menunggu','Ditinjau','Dilaporkan','Disetujui','Ditolak') NOT NULL DEFAULT 'Menunggu' AFTER `status_verifikasi`,
  ADD COLUMN `catatan_kurasi` text NULL AFTER `kurasi`,
  ADD COLUMN `bisa_nego` tinyint(1) NOT NULL DEFAULT 0,
  ADD COLUMN `penerima` varchar(150) NULL,
  ADD COLUMN `tipe_penerima` varchar(20) NULL,
  ADD COLUMN `lelang_info` json NULL,
  ADD COLUMN `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  ADD UNIQUE KEY `kode_produk` (`kode_produk`);

-- Kategori mengikuti pilihan di form Unggah Barang (kategori lain dibuat otomatis saat dipakai)
DELETE FROM `kategori`;
INSERT INTO `kategori` (`kategori_id`,`nama_kategori`) VALUES
(1,'Furnitur'),
(2,'Kendaraan'),
(3,'Elektronik'),
(4,'Dekorasi'),
(5,'Musik'),
(6,'Peralatan');
ALTER TABLE `kategori` AUTO_INCREMENT = 7;

INSERT INTO `barang` (`barang_id`,`kode_produk`,`pemilik_id`,`nama_pemilik`,`kategori_id`,`nama_barang`,`deskripsi`,`kondisi`,`harga`,`ketentuan_tukar`,`lokasi`,`foto_barang`,`tipe_transaksi`,`status_barang`,`status_verifikasi`,`kurasi`,`catatan_kurasi`,`bisa_nego`,`penerima`,`tipe_penerima`,`lelang_info`,`created_at`)
VALUES
(101,1,2,NULL,2,'Sepeda Kota Vintage',NULL,'Baik',750000,NULL,'Wonokromo','/images/vintage-bike.jpg','jual','tersedia','disetujui','Disetujui',NULL,1,NULL,NULL,NULL,'2026-10-01 08:00:00'),
(102,2,2,NULL,1,'Meja Makan Kayu Jati',NULL,'Sangat baik',NULL,NULL,'Rungkut','/images/meja-jati.jpg','tukar','tersedia','disetujui','Disetujui',NULL,0,NULL,NULL,NULL,'2026-10-01 08:00:00'),
(103,3,2,NULL,1,'Kursi Cafe Minimalis',NULL,'Baik',280000,NULL,'Sukolilo','/images/kursi-cafe.jpg','lelang','tersedia','disetujui','Disetujui',NULL,0,NULL,NULL,NULL,'2026-10-01 08:00:00'),
(104,4,2,NULL,3,'Kamera Analog 35mm Vintage',NULL,'Baik',450000,NULL,'Tegalsari','/images/hero-antique.jpg','jual','tersedia','disetujui','Disetujui',NULL,0,NULL,NULL,NULL,'2026-10-01 08:00:00'),
(105,5,2,NULL,5,'Gitar Akustik Klasik Yamaha',NULL,'Sangat baik',NULL,NULL,'Gubeng','/images/vintage-bike.jpg','tukar','tersedia','disetujui','Disetujui',NULL,0,NULL,NULL,NULL,'2026-10-01 08:00:00'),
(106,6,2,NULL,4,'Lampu Meja Art Deco Kuningan',NULL,'Baik',180000,NULL,'Genteng','/images/kursi-cafe.jpg','lelang','tersedia','disetujui','Disetujui',NULL,0,NULL,NULL,NULL,'2026-10-01 08:00:00'),
(1,NULL,NULL,'Nadia Rahma',NULL,'Meja Belajar Kayu',NULL,'Kondisi baik',NULL,NULL,NULL,'/ImageMejaBelajarKayu.png','donasi','pending','pending','Menunggu','Perlu cek kelengkapan baut dan kebersihan kayu.',0,NULL,NULL,NULL,'2026-11-20 09:00:00'),
(2,NULL,NULL,'Rian Putra',NULL,'Kamera Analog',NULL,'Fungsi normal, mulus',NULL,NULL,NULL,'/images/hero-antique.jpg','lelang','pending','pending','Ditinjau','Shutter speed dan aperture bekerja dengan baik.',0,NULL,NULL,NULL,'2026-11-20 09:00:00'),
(3,NULL,2,NULL,NULL,'Sepeda Lipat',NULL,'Cat orisinal, siap pakai',NULL,NULL,NULL,'/images/vintage-bike.jpg','jual','pending','pending','Dilaporkan','Laporan terkait foto kurang jelas dari sudut belakang.',0,NULL,NULL,NULL,'2026-11-20 09:00:00'),
(4,NULL,6,NULL,NULL,'baju',NULL,'Bekas - Baik',NULL,NULL,NULL,'/uploads/barang/seed-barang-4.jpg','donasi','tersedia','disetujui','Disetujui',NULL,0,NULL,NULL,NULL,'2026-11-20 09:00:00'),
(5,NULL,2,NULL,1,'Kursi Gaming','siap duduk lama','Sangat baik',500000,NULL,'Wonocolo','/uploads/barang/seed-barang-5.jpg','jual','pending','ditolak','Ditolak',NULL,1,NULL,NULL,NULL,'2026-12-01 16:02:05'),
(6,NULL,2,NULL,1,'Kursi Gaming','siap duduk dan main  berjam jam','Sangat baik',500000,NULL,'Ketintang','/uploads/barang/seed-barang-6.jpg','jual','tersedia','disetujui','Disetujui','when yh',1,NULL,NULL,NULL,'2026-12-01 16:03:04');

ALTER TABLE `barang` AUTO_INCREMENT = 107;
