ALTER TABLE "faq" ADD COLUMN "question_en" text;--> statement-breakpoint
ALTER TABLE "faq" ADD COLUMN "answer_en" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "faq" ADD CONSTRAINT "faq_english" CHECK (("faq"."question_en" is null) = ("faq"."answer_en" is null));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_language" CHECK ("users"."language" in ('id', 'en'));--> statement-breakpoint
INSERT INTO "faq" ("sort_order", "question", "answer")
SELECT coalesce(max("sort_order"), -1) + 1, 'Bagaimana mengganti bahasa aplikasi?', 'Tekan tombol bendera di kanan atas. Tombolnya menunjukkan bahasa yang sedang dipakai: ID untuk bahasa Indonesia, EN untuk bahasa Inggris. Yang sedang Anda ketik tidak hilang.

Pilihan ini diingat di akun Anda, juga di perangkat lain. Laporan, PDF, dan pesan WhatsApp tetap berbahasa Indonesia.' FROM "faq";
