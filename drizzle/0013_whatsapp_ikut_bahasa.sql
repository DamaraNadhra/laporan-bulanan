-- WhatsApp messages follow the language of whoever gets them. An answer that admin changed, or gave its own English, stays as it is.
UPDATE "faq" SET "answer" = 'Tekan tombol bendera di kanan atas. Tombolnya menunjukkan bahasa yang sedang dipakai: ID untuk bahasa Indonesia, EN untuk bahasa Inggris. Yang sedang Anda ketik tidak hilang.

Pilihan ini diingat di akun Anda, juga di perangkat lain. Pesan WhatsApp untuk Anda ikut memakai bahasa ini, mulai dari pesan berikutnya. Laporan dan PDF-nya tetap berbahasa Indonesia.' WHERE "question" = 'Bagaimana mengganti bahasa aplikasi?' AND "question_en" IS NULL AND "answer" = 'Tekan tombol bendera di kanan atas. Tombolnya menunjukkan bahasa yang sedang dipakai: ID untuk bahasa Indonesia, EN untuk bahasa Inggris. Yang sedang Anda ketik tidak hilang.

Pilihan ini diingat di akun Anda, juga di perangkat lain. Laporan, PDF, dan pesan WhatsApp tetap berbahasa Indonesia.';
