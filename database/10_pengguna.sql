-- =============================================================================
-- 10_pengguna.sql
-- Panel Admin → Pengguna: akun yang dihapus ditandai "Dihapus" (bukan dihapus fisik),
-- agar barang, transaksi, dan chat yang merujuk akun tersebut tetap utuh.
-- =============================================================================

ALTER TABLE `user`
  MODIFY `status` ENUM('Aktif','Nonaktif','Dihapus') NOT NULL DEFAULT 'Aktif';
