-- =============================================================================
-- 14_lihat_password.sql
-- Permintaan tim: admin bisa melihat password pengguna di Panel Admin → Pengguna.
-- Login tetap memakai hash (kolom password). Kolom password_lihat berisi salinan
-- teks biasa dan HANYA dikirim ke akun admin. Jangan dipakai untuk aplikasi sungguhan.
-- =============================================================================

ALTER TABLE `user`
  ADD COLUMN `password_lihat` varchar(128) NULL AFTER `password`;

-- Password akun hasil uji (sama dengan 04_akun.sql)
UPDATE `user` SET `password_lihat` = 'admin123' WHERE `username` = 'admin';
UPDATE `user` SET `password_lihat` = 'password123' WHERE `username` = 'budi';
UPDATE `user` SET `password_lihat` = 'password123' WHERE `username` = 'siti';
UPDATE `user` SET `password_lihat` = 'mirrai123' WHERE `username` = 'mirrai123';
UPDATE `user` SET `password_lihat` = 'mirrai123' WHERE `username` = 'mirrai';
UPDATE `user` SET `password_lihat` = 'fandi123' WHERE `username` = 'fandi123';
UPDATE `user` SET `password_lihat` = 'ihtada123' WHERE `username` = 'tyo123';
