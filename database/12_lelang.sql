-- =============================================================================
-- 12_lelang.sql
-- Lelang sesuai frontend: tawaran (penawaran_lelang) dicatat per barang di beranda,
-- hasil lelang (pemenang / ditutup) dicatat di tabel lelang. Kolom lama tetap ada.
-- =============================================================================

ALTER TABLE `penawaran_lelang`
  MODIFY `lelang_id` int NULL,
  MODIFY `user_id` int NULL,
  MODIFY `waktu_penawaran` datetime(3) DEFAULT CURRENT_TIMESTAMP(3),
  ADD COLUMN `kode_penawaran` varchar(40) NULL AFTER `penawaran_id`,   -- "BID-..." dari frontend
  ADD COLUMN `kode_barang` varchar(20) NULL,                           -- id barang di frontend
  ADD COLUMN `barang_id` int NULL,
  ADD COLUMN `nama_penawar` varchar(100) NULL,
  ADD COLUMN `nama_barang` varchar(150) NULL,
  ADD COLUMN `foto_barang` varchar(255) NULL,
  ADD COLUMN `nama_penjual` varchar(100) NULL,
  ADD COLUMN `data_tambahan` longtext NULL,
  ADD COLUMN `diperbarui` datetime(3) NULL,
  ADD UNIQUE KEY `kode_penawaran` (`kode_penawaran`),
  ADD KEY `kode_barang` (`kode_barang`);

ALTER TABLE `lelang`
  MODIFY `barang_id` int NULL,
  MODIFY `penjual_id` int NULL,
  MODIFY `harga_awal` decimal(15,2) NULL,
  MODIFY `waktu_mulai` datetime NULL,
  MODIFY `waktu_selesai` datetime NULL,
  ADD COLUMN `kode_hasil` varchar(40) NULL AFTER `lelang_id`,        -- "LLG-..." dari frontend
  ADD COLUMN `kode_barang` varchar(20) NULL,
  ADD COLUMN `nama_barang` varchar(150) NULL,
  ADD COLUMN `nama_pemenang` varchar(100) NULL,
  ADD COLUMN `kode_penawaran` varchar(40) NULL,
  ADD COLUMN `kode_transaksi` varchar(40) NULL,
  ADD COLUMN `status_hasil` varchar(40) NULL,                         -- Pemenang Ditetapkan / Ditutup Tanpa Pemenang
  ADD COLUMN `data_tambahan` longtext NULL,
  ADD COLUMN `dibuat` datetime(3) NULL,
  ADD COLUMN `diperbarui` datetime(3) NULL,
  ADD UNIQUE KEY `kode_hasil` (`kode_hasil`);

-- Tawaran lelang hasil uji tim (diimpor lewat PUT /api/auction-bids atas nama penawar aslinya)
INSERT INTO `penawaran_lelang` (`penawaran_id`, `kode_penawaran`, `lelang_id`, `user_id`, `jumlah_penawaran`, `waktu_penawaran`, `kode_barang`, `barang_id`, `nama_penawar`, `nama_barang`, `foto_barang`, `nama_penjual`, `data_tambahan`, `diperbarui`) VALUES (1,'BID-1795860627339-ego6u',NULL,6,300000.00,'2026-11-28 10:10:27.339','3',103,'fandi','Kursi Cafe Minimalis','/images/kursi-cafe.jpg','Budi Santoso','{}','2026-11-28 10:10:27.339');
INSERT INTO `penawaran_lelang` (`penawaran_id`, `kode_penawaran`, `lelang_id`, `user_id`, `jumlah_penawaran`, `waktu_penawaran`, `kode_barang`, `barang_id`, `nama_penawar`, `nama_barang`, `foto_barang`, `nama_penjual`, `data_tambahan`, `diperbarui`) VALUES (2,'BID-1796140535983-nv9y2',NULL,6,315000.00,'2026-12-01 15:55:35.982','3',103,'fandi','Kursi Cafe Minimalis','/images/kursi-cafe.jpg','Budi Santoso','{}','2026-12-01 15:55:35.982');
