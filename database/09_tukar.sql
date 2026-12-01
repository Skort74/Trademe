-- =============================================================================
-- 09_tukar.sql
-- Pengajuan tukar barang (alur frontend): pengaju menawarkan barangnya, pemilik
-- menerima/menolak, lalu keduanya bergantian mengusulkan lokasi & waktu temu.
-- Setelah sepakat dibuat transaksi kategori "Tukar" (lihat kolom kode_transaksi).
-- =============================================================================

CREATE TABLE IF NOT EXISTS `tukar` (
  `kode_tukar` varchar(40) NOT NULL,              -- "TKR-..." dari frontend
  `kode_barang` varchar(20) NULL,                  -- id barang di frontend
  `barang_id` int NULL,
  `nama_barang` varchar(150) NULL,
  `foto_barang` varchar(255) NULL,
  `pemilik_id` int NULL,
  `nama_pemilik` varchar(100) NULL,
  `pengaju_id` int NULL,
  `nama_pengaju` varchar(100) NULL,
  `barang_ditawarkan` varchar(150) NULL,
  `kondisi_ditawarkan` varchar(50) NULL,
  `deskripsi_ditawarkan` text NULL,
  `foto_ditawarkan` varchar(255) NULL,
  `pesan` text NULL,
  `status` varchar(20) NOT NULL DEFAULT 'Menunggu',  -- Menunggu | Diterima | Ditolak
  `ditolak_otomatis` tinyint(1) NOT NULL DEFAULT 0,   -- ditutup karena pengajuan lain diterima
  `usulan_temu` longtext NULL,                     -- [{ by, location, coords, time, at }]
  `riwayat` longtext NULL,                         -- [{ by, time }] untuk notifikasi chat
  `kode_transaksi` varchar(40) NULL,
  `data_tambahan` longtext NULL,
  `dibuat` datetime(3) NULL,
  `diperbarui` datetime(3) NULL,
  PRIMARY KEY (`kode_tukar`),
  KEY `fk_tukar_barang` (`barang_id`),
  KEY `fk_tukar_pemilik` (`pemilik_id`),
  KEY `fk_tukar_pengaju` (`pengaju_id`),
  CONSTRAINT `fk_tukar_barang` FOREIGN KEY (`barang_id`) REFERENCES `barang` (`barang_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_tukar_pemilik` FOREIGN KEY (`pemilik_id`) REFERENCES `user` (`user_id`),
  CONSTRAINT `fk_tukar_pengaju` FOREIGN KEY (`pengaju_id`) REFERENCES `user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Pengajuan tukar hasil uji tim (diimpor lewat PUT /api/swaps, record frontend kembali persis)
INSERT INTO `tukar` (`kode_tukar`, `kode_barang`, `barang_id`, `nama_barang`, `foto_barang`, `pemilik_id`, `nama_pemilik`, `pengaju_id`, `nama_pengaju`, `barang_ditawarkan`, `kondisi_ditawarkan`, `deskripsi_ditawarkan`, `foto_ditawarkan`, `pesan`, `status`, `ditolak_otomatis`, `usulan_temu`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES ('TKR-1796145110496-nfbsf','5',105,'Gitar Akustik Klasik Yamaha','/images/vintage-bike.jpg',2,'Budi Santoso',6,'fandi','Gitar akustik cort','Baik','masih mulus','/uploads/barang/seed-tkr-c206dcd54474418c82c92aadf7eb5554.jpg','','Ditolak',0,'[]','[]',NULL,'{\"meetingLocation\": \"Lokasi saat ini (-7.312353, 112.731407)\"}','2026-12-01 17:11:50.496','2026-12-01 17:12:17.177');
INSERT INTO `tukar` (`kode_tukar`, `kode_barang`, `barang_id`, `nama_barang`, `foto_barang`, `pemilik_id`, `nama_pemilik`, `pengaju_id`, `nama_pengaju`, `barang_ditawarkan`, `kondisi_ditawarkan`, `deskripsi_ditawarkan`, `foto_ditawarkan`, `pesan`, `status`, `ditolak_otomatis`, `usulan_temu`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES ('TKR-1796145201920-fj0y5','2',102,'Meja Makan Kayu Jati','/images/meja-jati.jpg',2,'Budi Santoso',6,'fandi','Meja belajar kerja','Baik','bisa buat kerja juga dan kuat','/uploads/barang/seed-tkr-102f01c4cb694b15bcd5aacb65bd4395.jpg','','Diterima',0,'[]','[]','TRX-1796145213372-73u4n','{\"meetingLocation\": \"Lokasi saat ini (-7.312343, 112.731432)\"}','2026-12-01 17:13:21.920','2026-12-01 17:13:33.373');
INSERT INTO `tukar` (`kode_tukar`, `kode_barang`, `barang_id`, `nama_barang`, `foto_barang`, `pemilik_id`, `nama_pemilik`, `pengaju_id`, `nama_pengaju`, `barang_ditawarkan`, `kondisi_ditawarkan`, `deskripsi_ditawarkan`, `foto_ditawarkan`, `pesan`, `status`, `ditolak_otomatis`, `usulan_temu`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES ('TKR-1796145826891-08bld','5',105,'Gitar Akustik Klasik Yamaha','/images/vintage-bike.jpg',2,'Budi Santoso',6,'fandi','Cort Guitar','Baik','mulusss','/uploads/barang/seed-tkr-538c2eb88f334bc8aa1a298dcff1ca62.jpg','','Diterima',0,'[{\"by\": \"fandi123\", \"location\": \"Taman bungkul, surabaya\", \"time\": \"2026-12-09T17:24:00.000Z\", \"at\": \"2026-12-01T17:24:31.693Z\"}, {\"by\": \"budi\", \"location\": \"graha pena\", \"time\": \"2026-12-08T17:25:00.000Z\", \"at\": \"2026-12-01T17:25:06.103Z\"}]','[{\"by\": \"fandi123\", \"time\": \"2026-12-01T17:23:46.891Z\"}, {\"by\": \"budi\", \"time\": \"2026-12-01T17:24:00.947Z\"}, {\"by\": \"fandi123\", \"time\": \"2026-12-01T17:24:31.693Z\"}, {\"by\": \"budi\", \"time\": \"2026-12-01T17:25:06.103Z\"}, {\"by\": \"fandi123\", \"time\": \"2026-12-01T17:25:11.063Z\"}]','TRX-1796145911063-r03kw','{\"meetingAgreedAt\": \"2026-12-01T17:25:11.063Z\"}','2026-12-01 17:23:46.891','2026-12-01 17:25:11.063');
INSERT INTO `tukar` (`kode_tukar`, `kode_barang`, `barang_id`, `nama_barang`, `foto_barang`, `pemilik_id`, `nama_pemilik`, `pengaju_id`, `nama_pengaju`, `barang_ditawarkan`, `kondisi_ditawarkan`, `deskripsi_ditawarkan`, `foto_ditawarkan`, `pesan`, `status`, `ditolak_otomatis`, `usulan_temu`, `riwayat`, `kode_transaksi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES ('TKR-1796146141255-t2jww','2',102,'Meja Makan Kayu Jati','/images/meja-jati.jpg',2,'Budi Santoso',6,'fandi','Meja kerja','Baik','masih bagus','/uploads/barang/seed-tkr-aa9986e53b174d73b6d95533782c2437.jpg','','Diterima',0,'[{\"by\": \"fandi123\", \"location\": \"Lokasi saat ini (-7.312381, 112.731339)\", \"coords\": {\"latitude\": -7.312380738094393, \"longitude\": 112.73133857274493}, \"time\": \"2026-12-02T17:29:00.000Z\", \"at\": \"2026-12-01T17:29:23.899Z\"}, {\"by\": \"budi\", \"location\": \"Graha Sentosa, Wonorejo, Surabaya, East Java\", \"coords\": {\"latitude\": -7.3096209, \"longitude\": 112.7893825}, \"time\": \"2026-12-03T09:00:00.000Z\", \"at\": \"2026-12-01T17:30:00.344Z\"}]','[{\"by\": \"fandi123\", \"time\": \"2026-12-01T17:29:01.255Z\"}, {\"by\": \"budi\", \"time\": \"2026-12-01T17:29:11.629Z\"}, {\"by\": \"fandi123\", \"time\": \"2026-12-01T17:29:23.899Z\"}, {\"by\": \"budi\", \"time\": \"2026-12-01T17:30:00.344Z\"}, {\"by\": \"fandi123\", \"time\": \"2026-12-01T17:30:09.088Z\"}, {\"by\": \"budi\", \"time\": \"2026-12-01T17:30:16.064Z\"}]','TRX-1796146209087-0ptwe','{\"meetingAgreedAt\": \"2026-12-01T17:30:09.088Z\"}','2026-12-01 17:29:01.255','2026-12-01 17:30:16.064');
