-- =============================================================================
-- 04_akun.sql
-- Kolom yang dibutuhkan frontend (username, status) + akun hasil uji tim.
-- Password di-hash (werkzeug), sama seperti pendaftaran lewat backend.
-- Foto profil ada di backend/uploads/profiles/seed-*.
-- =============================================================================

ALTER TABLE `user`
  ADD COLUMN `username` VARCHAR(50) NULL AFTER `user_id`,
  ADD COLUMN `status` ENUM('Aktif','Nonaktif') NOT NULL DEFAULT 'Aktif',
  ADD UNIQUE KEY `username` (`username`);

-- Akun contoh lama memakai password teks biasa (tidak bisa dipakai login) → diganti akun uji
DELETE FROM `user`;

INSERT INTO `user`
  (`user_id`,`username`,`nama`,`email`,`password`,`no_hp`,`alamat`,`role`,`foto_profil`,`tanggal_daftar`,`status`)
VALUES
(1,'admin','Admin TradeMe','admin@treadme.com','scrypt:32768:8:1$u89h5Wh5Wun3S0rr$c58414ad30734d3086e4944748448092898b86fa0a9efc68655bd5a42a638da54c413e4e671f14f4d8cccd3bf823355e690fd99e74552cb95e5124ae518d481b',NULL,NULL,'admin',NULL,'2026-11-01 00:00:00','Aktif'),
(2,'budi','Budi Santoso','budi@treadme.com','scrypt:32768:8:1$RrnGAubnmk5c9B4P$68967c181db20236b84888929b1e7487b584d6ce758183817716ea3b3bdbeab92da13274222c582966209e0018accdd6d3439c8d7456db04146d9c6f850b9537',NULL,'Surabaya, Jawa Timur','pengguna','/uploads/profiles/seed-budi.jpg','2026-11-01 00:00:00','Aktif'),
(3,'siti','Siti Rahma','siti@gmail.com','scrypt:32768:8:1$otdg32wrUj7Zt6M8$0fc8a9edcc1855cff7d43e0f976270de0b3acbd249aea5174c029edfa4d9d38d3492878214f0e25d1cb38783af7d0b34b773822ccf62beee578fe3e9a4c0863e',NULL,NULL,'pengguna',NULL,'2026-11-01 00:00:00','Aktif'),
(4,'mirrai123','mirrai','mirrai123@contoh.com','scrypt:32768:8:1$2X8SPKkaLjwwl5Kf$c760a1b6aca94890f637be28e3561fa7ee0b715826ba4fd00bab9cfcf36bd66d2f8dccec2f34ce998a7d9e8dd12f59909f0e8a06198c7bf00c767f1c2c802a01',NULL,NULL,'pengguna',NULL,'2026-11-09 14:20:08','Aktif'),
(5,'mirrai','pe','mirrai@contohakun.com','scrypt:32768:8:1$yIKXkDFVtBfZnOZf$da8378cfedcc7bc3eb004a4245b939e14af6da03f63214338fa41bada26312f609e28b06cedeab5bc634745d093109210f399047ddb950955fdc2504c2217325',NULL,NULL,'pengguna',NULL,'2026-11-10 04:21:28','Aktif'),
(6,'fandi123','fandi','fandi123@contoh.com','scrypt:32768:8:1$UfCAO6N67yIBI2Yi$cd958e3a0c6d8203be34bfdca7ba964ca73b788bcc8e115e37c9445dbcbcdf51d739d249bed46048740d07760a3cc8c77b74cabee9f8e41e4958a800fc748b1b',NULL,'Surabaya, Jawa Timur','pengguna','/uploads/profiles/seed-fandi123.jpg','2026-11-10 06:25:43','Aktif'),
(7,'tyo123','tyo','tyo123@contoh.com','scrypt:32768:8:1$Mjh9oVRBpvgbh3cx$6ccf1ae7deca26286fffc993380c2b717b58b079bfa06678cc1ec8a918dd66823a698f893ee323a9fe62771c6c0ee06544a628d91702bee8309fa728a1283c82',NULL,NULL,'pengguna',NULL,'2026-11-11 05:32:48','Aktif');

ALTER TABLE `user` AUTO_INCREMENT = 8;
