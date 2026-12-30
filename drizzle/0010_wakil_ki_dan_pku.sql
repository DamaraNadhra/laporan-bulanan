ALTER TYPE "public"."user_role" ADD VALUE 'wakil_ki' BEFORE 'ku';--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'pku' BEFORE 'pengurus';--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_role_level";--> statement-breakpoint
ALTER TABLE "report_signatures" ADD COLUMN "signer_role" "user_role";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_level" CHECK (("users"."level" = 'admin') = ("users"."role" is null));--> statement-breakpoint
INSERT INTO "faq" ("sort_order", "question", "answer")
SELECT coalesce(max("sort_order"), -1) + 1, 'Apa tugas penerobos, KI, Wakil KI, KU, dan PKU?', 'Di kelompok:
Penerobos mengisi laporan dan mengirimnya ke KI.
KU, PKU, dan pengurus membantu mengisi, tapi tidak mengirim.
KI dan Wakil KI memeriksa laporan, lalu menyetujui dengan tanda tangan atau mengembalikannya. Cukup salah satu. Yang lebih dulu memutuskan yang berlaku, dan namanya tertulis di bawah tanda tangan.

Di desa, semua akun melihat hal yang sama: papan desa, laporan yang sudah disetujui, dan notulen.' FROM "faq";
