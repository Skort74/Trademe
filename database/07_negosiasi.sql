-- =============================================================================
-- 07_negosiasi.sql
-- Kolom nego yang dibutuhkan frontend: ID nego dari frontend, status lengkap
-- (pending, counter_buyer, counter_seller, accepted, rejected, cancelled, checked_out),
-- riwayat tawar-menawar bergantian, dan transaksi hasil checkout.
-- Kolom lama tetap ada & diisi (harga_awal, harga_tawaran, status_negosiasi).
-- =============================================================================

ALTER TABLE `negosiasi`
  MODIFY `barang_id` int NULL,
  MODIFY `penjual_id` int NULL,
  MODIFY `pembeli_id` int NULL,
  MODIFY `harga_awal` decimal(15,2) NULL,
  MODIFY `harga_tawaran` decimal(15,2) NULL,
  ADD COLUMN `kode_nego` varchar(20) NULL AFTER `negosiasi_id`,
  ADD COLUMN `kode_barang` varchar(20) NULL AFTER `barang_id`,
  ADD COLUMN `nama_barang` varchar(150) NULL,
  ADD COLUMN `nama_pembeli` varchar(100) NULL,
  ADD COLUMN `status` varchar(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN `riwayat` longtext NULL,
  ADD COLUMN `kode_transaksi` varchar(40) NULL,
  ADD COLUMN `data_tambahan` longtext NULL,
  ADD COLUMN `dibuat` datetime(3) NULL,
  ADD COLUMN `diperbarui` datetime(3) NULL,
  ADD UNIQUE KEY `kode_nego` (`kode_nego`);

-- Nego hasil uji tim (diimpor lewat PUT /api/offers, record frontend kembali persis)
INSERT INTO `negosiasi` (`negosiasi_id`, `kode_nego`, `barang_id`, `kode_barang`, `penjual_id`, `pembeli_id`, `harga_awal`, `harga_tawaran`, `status_negosiasi`, `nama_barang`, `nama_pembeli`, `status`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (1,'1795859944104',101,'1',2,6,650000.00,720000.00,'diterima','Sepeda Kota Vintage','fandi','checked_out','[{\"actor\": \"buyer\", \"price\": 650000, \"note\": \"fandi mengajukan harga Rp650.000\", \"time\": \"2026-11-28T09:59:04.104Z\"}, {\"actor\": \"seller\", \"price\": 730000, \"note\": \"Penjual mengusulkan harga Rp730.000\", \"time\": \"2026-11-28T09:59:11.803Z\"}, {\"actor\": \"buyer\", \"price\": 720000, \"note\": \"fandi mengajukan ulang harga Rp720.000\", \"time\": \"2026-11-28T09:59:39.687Z\"}, {\"actor\": \"seller\", \"price\": 720000, \"note\": \"Penjual menerima harga Rp720.000\", \"time\": \"2026-11-28T10:01:42.587Z\"}]','TRX-1795860116257-71wnc','{}','2026-11-28 09:59:04.104','2026-11-28 10:01:56.257');
INSERT INTO `negosiasi` (`negosiasi_id`, `kode_nego`, `barang_id`, `kode_barang`, `penjual_id`, `pembeli_id`, `harga_awal`, `harga_tawaran`, `status_negosiasi`, `nama_barang`, `nama_pembeli`, `status`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (2,'1795860377323',101,'1',2,6,700000.00,730000.00,'diterima','Sepeda Kota Vintage','fandi','checked_out','[{\"actor\": \"buyer\", \"price\": 700000, \"note\": \"fandi mengajukan harga Rp700.000\", \"time\": \"2026-11-28T10:06:17.324Z\"}, {\"actor\": \"seller\", \"price\": 730000, \"note\": \"Penjual mengusulkan harga Rp730.000\", \"time\": \"2026-11-28T10:06:25.804Z\"}, {\"actor\": \"buyer\", \"price\": 730000, \"note\": \"Pembeli menerima harga Rp730.000\", \"time\": \"2026-11-28T10:06:29.048Z\"}]','TRX-1795860399171-z12z3','{}','2026-11-28 10:06:17.323','2026-11-28 10:06:39.171');
INSERT INTO `negosiasi` (`negosiasi_id`, `kode_nego`, `barang_id`, `kode_barang`, `penjual_id`, `pembeli_id`, `harga_awal`, `harga_tawaran`, `status_negosiasi`, `nama_barang`, `nama_pembeli`, `status`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (3,'1795931525219',101,'1',2,6,500000.00,650000.00,'dibatalkan','Sepeda Kota Vintage','fandi','cancelled','[{\"actor\": \"buyer\", \"price\": 500000, \"note\": \"fandi mengajukan harga Rp500.000\", \"time\": \"2026-11-29T05:52:05.219Z\"}, {\"actor\": \"seller\", \"price\": 650000, \"note\": \"Penjual mengusulkan harga Rp650.000\", \"time\": \"2026-11-29T05:52:13.371Z\"}]',NULL,'{}','2026-11-29 05:52:05.219','2026-11-29 05:52:16.854');
INSERT INTO `negosiasi` (`negosiasi_id`, `kode_nego`, `barang_id`, `kode_barang`, `penjual_id`, `pembeli_id`, `harga_awal`, `harga_tawaran`, `status_negosiasi`, `nama_barang`, `nama_pembeli`, `status`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (4,'1796141015647',6,'upl-6',2,6,500000.00,500000.00,'diterima','Kursi Gaming','fandi','checked_out','[{\"actor\": \"buyer\", \"price\": 500000, \"note\": \"fandi mengajukan harga Rp500.000\", \"time\": \"2026-12-01T16:03:35.647Z\"}, {\"actor\": \"seller\", \"price\": 500000, \"note\": \"Penjual menerima harga Rp500.000\", \"time\": \"2026-12-01T16:03:43.618Z\"}]','TRX-1796141034879-b9mc5','{}','2026-12-01 16:03:35.647','2026-12-01 16:03:54.880');
