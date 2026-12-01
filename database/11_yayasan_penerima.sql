-- =============================================================================
-- 11_yayasan_penerima.sql
-- Yayasan mitra & pengajuan penerima donasi sesuai frontend (Halaman Donasi,
-- Ajukan Penerima, Panel Admin → Yayasan & Verifikasi Penerima).
-- =============================================================================

ALTER TABLE `yayasan_mitra`
  MODIFY `logo` varchar(500) NULL,
  ADD COLUMN `kode_yayasan` varchar(40) NULL AFTER `yayasan_id`,  -- "YYS-..." dari frontend
  ADD COLUMN `kebutuhan` text NULL,
  ADD COLUMN `sumber` varchar(40) NULL,                            -- Admin / Pengajuan penerima
  ADD COLUMN `kode_pengajuan` varchar(40) NULL,
  ADD COLUMN `data_tambahan` longtext NULL,
  ADD COLUMN `dibuat` datetime(3) NULL,
  ADD COLUMN `diperbarui` datetime(3) NULL,
  ADD UNIQUE KEY `kode_yayasan` (`kode_yayasan`);

ALTER TABLE `pengajuan_donasi`
  MODIFY `user_id` int NULL,
  ADD COLUMN `kode_pengajuan` varchar(40) NULL AFTER `pengajuan_id`,  -- "PNR-..." dari frontend
  ADD COLUMN `nama_lembaga` varchar(150) NULL,
  ADD COLUMN `nama_penerima` varchar(150) NULL,
  ADD COLUMN `nama_pemohon` varchar(100) NULL,
  ADD COLUMN `email_pemohon` varchar(100) NULL,
  ADD COLUMN `foto` varchar(500) NULL,
  ADD COLUMN `dokumen` longtext NULL,                                  -- daftar nama file dokumen
  ADD COLUMN `status` varchar(20) NOT NULL DEFAULT 'Menunggu',         -- Menunggu | Disetujui | Ditolak
  ADD COLUMN `catatan_admin` text NULL,
  ADD COLUMN `diverifikasi` varchar(40) NULL,
  ADD COLUMN `data_tambahan` longtext NULL,
  ADD COLUMN `dibuat` datetime(3) NULL,
  ADD COLUMN `diperbarui` datetime(3) NULL,
  ADD UNIQUE KEY `kode_pengajuan` (`kode_pengajuan`);

-- Yayasan & pengajuan penerima (data awal frontend, diimpor lewat API, kembali persis)
INSERT INTO `yayasan_mitra` (`yayasan_id`, `kode_yayasan`, `nama_yayasan`, `deskripsi`, `alamat`, `kontak`, `logo`, `status_aktif`, `created_at`, `kebutuhan`, `sumber`, `kode_pengajuan`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (1,'YYS-001','Yayasan Kasih Anak',NULL,'Gubeng, Surabaya',NULL,'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=800&q=80','aktif','2026-12-01 18:40:30','Buku pelajaran, seragam sekolah, mainan edukatif',NULL,NULL,'{}',NULL,NULL);
INSERT INTO `yayasan_mitra` (`yayasan_id`, `kode_yayasan`, `nama_yayasan`, `deskripsi`, `alamat`, `kontak`, `logo`, `status_aktif`, `created_at`, `kebutuhan`, `sumber`, `kode_pengajuan`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (2,'YYS-002','Panti Asuhan Harapan',NULL,'Wonokromo, Surabaya',NULL,'https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=800&q=80','aktif','2026-12-01 18:40:30','Peralatan dapur, selimut, pakaian layak pakai',NULL,NULL,'{}',NULL,NULL);
INSERT INTO `yayasan_mitra` (`yayasan_id`, `kode_yayasan`, `nama_yayasan`, `deskripsi`, `alamat`, `kontak`, `logo`, `status_aktif`, `created_at`, `kebutuhan`, `sumber`, `kode_pengajuan`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (3,'YYS-003','Rumah Singgah Mandiri',NULL,'Rungkut, Surabaya',NULL,'https://images.unsplash.com/photo-1531206715517-5c0ba140b2b8?auto=format&fit=crop&w=800&q=80','aktif','2026-12-01 18:40:30','Furnitur bekas, elektronik fungsional, bahan bangunan',NULL,NULL,'{}',NULL,NULL);
INSERT INTO `pengajuan_donasi` (`pengajuan_id`, `kode_pengajuan`, `user_id`, `dokumen_pendukung`, `alasan_kebutuhan`, `ketentuan_tukar`, `izinkan_tambah_uang`, `tipe_pemohon`, `lokasi`, `nama_lembaga`, `nama_penerima`, `nama_pemohon`, `email_pemohon`, `foto`, `dokumen`, `status`, `catatan_admin`, `diverifikasi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (1,'PNR-001',NULL,NULL,'Buku, meja belajar, pakaian anak',NULL,0,'perorangan','Sukolilo, Surabaya',NULL,'Siti Aminah','Siti Aminah',NULL,'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80',NULL,'Disetujui',NULL,NULL,'{}',NULL,NULL);
INSERT INTO `pengajuan_donasi` (`pengajuan_id`, `kode_pengajuan`, `user_id`, `dokumen_pendukung`, `alasan_kebutuhan`, `ketentuan_tukar`, `izinkan_tambah_uang`, `tipe_pemohon`, `lokasi`, `nama_lembaga`, `nama_penerima`, `nama_pemohon`, `email_pemohon`, `foto`, `dokumen`, `status`, `catatan_admin`, `diverifikasi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (2,'PNR-002',NULL,NULL,'Peralatan rumah tangga',NULL,0,'perorangan','Rungkut, Surabaya',NULL,'Pak Hasan','Pak Hasan',NULL,'https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?auto=format&fit=crop&w=800&q=80',NULL,'Disetujui',NULL,NULL,'{}',NULL,NULL);
INSERT INTO `pengajuan_donasi` (`pengajuan_id`, `kode_pengajuan`, `user_id`, `dokumen_pendukung`, `alasan_kebutuhan`, `ketentuan_tukar`, `izinkan_tambah_uang`, `tipe_pemohon`, `lokasi`, `nama_lembaga`, `nama_penerima`, `nama_pemohon`, `email_pemohon`, `foto`, `dokumen`, `status`, `catatan_admin`, `diverifikasi`, `data_tambahan`, `dibuat`, `diperbarui`) VALUES (3,'PNR-003',NULL,NULL,'Furnitur dan elektronik',NULL,0,'perorangan','Tegalsari, Surabaya',NULL,'Keluarga Ibu Ratna','Keluarga Ibu Ratna',NULL,'https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=800&q=80',NULL,'Disetujui',NULL,NULL,'{}',NULL,NULL);
