-- =============================================================================
-- 13_reset_password.sql
-- Lupa password tanpa email: pengguna mengirim permintaan dari halaman login,
-- admin mengatur ulang password lewat Panel Admin → Pengguna (permintaan lalu dihapus).
-- =============================================================================

ALTER TABLE `user`
  ADD COLUMN `minta_reset` datetime NULL COMMENT 'Waktu pengguna meminta atur ulang password';
