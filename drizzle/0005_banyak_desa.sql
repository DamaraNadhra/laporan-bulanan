CREATE TABLE "desa" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "desa_slug_unique" UNIQUE("slug"),
	CONSTRAINT "desa_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "kelompok" ADD COLUMN "desa_id" integer;--> statement-breakpoint
ALTER TABLE "notulen" ADD COLUMN "desa_id" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "desa_id" integer;--> statement-breakpoint
INSERT INTO "desa" ("slug", "name") SELECT 'desa-timur', 'Desa Timur' WHERE EXISTS (SELECT 1 FROM "kelompok") OR EXISTS (SELECT 1 FROM "notulen") OR EXISTS (SELECT 1 FROM "users" WHERE "level" = 'desa');--> statement-breakpoint
UPDATE "kelompok" SET "desa_id" = (SELECT "id" FROM "desa");--> statement-breakpoint
UPDATE "notulen" SET "desa_id" = (SELECT "id" FROM "desa");--> statement-breakpoint
UPDATE "users" SET "desa_id" = (SELECT "id" FROM "desa") WHERE "level" = 'desa';--> statement-breakpoint
ALTER TABLE "kelompok" ALTER COLUMN "desa_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notulen" ALTER COLUMN "desa_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "blocked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kelompok" ADD CONSTRAINT "kelompok_desa_id_desa_id_fk" FOREIGN KEY ("desa_id") REFERENCES "public"."desa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notulen" ADD CONSTRAINT "notulen_desa_id_desa_id_fk" FOREIGN KEY ("desa_id") REFERENCES "public"."desa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_desa_id_desa_id_fk" FOREIGN KEY ("desa_id") REFERENCES "public"."desa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_desa_level" CHECK (("users"."level" = 'desa') = ("users"."desa_id" is not null));--> statement-breakpoint
-- The first answers did not know about the system lock and blocking yet, and one was unclear about printing. An answer that admin has changed stays as it is.
UPDATE "faq" SET "answer" = "answer" || '

Lain halnya kalau tertulis “Sistem sedang dikunci admin”. Itu berlaku untuk semua orang dan hanya sementara: laporan dan PDF tetap bisa dilihat, tapi belum ada yang bisa mengisi, mengirim, atau menyetujui.' WHERE "question" = 'Apa artinya kalau laporan terkunci?' AND "answer" = 'KI sudah menyetujui dan waktu untuk memperbaiki sudah habis. Laporan masih bisa dilihat dan diunduh, tapi tidak bisa diubah.

Kalau ada yang salah, minta admin membukanya lagi. Setelah diperbaiki, laporan dikirim dan disetujui KI sekali lagi.';--> statement-breakpoint
UPDATE "faq" SET "answer" = "answer" || '

Kalau tertulis bahwa akun Anda sedang diblokir, kata sandinya tidak perlu diganti. Minta admin membuka blokirnya.' WHERE "question" = 'Bagaimana kalau saya lupa kata sandi?' AND "answer" = 'Minta admin membuatkan kata sandi baru.

Setelah 5 kali salah, Anda perlu menunggu 15 menit sebelum bisa mencoba lagi.';--> statement-breakpoint
UPDATE "faq" SET "answer" = 'Untuk menjawab pertanyaan khusus dari daerah atau pusat, kalau bulan itu ada.

Bagian ini boleh dikosongkan. Kalau kosong, laporan tetap lengkap dan bisa dikirim, dan bagian ini tidak ikut tercetak.' WHERE "question" = 'Untuk apa bagian “Laporan lainnya”?' AND "answer" = 'Untuk menjawab pertanyaan khusus dari daerah atau pusat, kalau bulan itu ada.

Bagian ini boleh dikosongkan. Laporan tetap lengkap dan bisa dikirim, dan bagian ini tidak ikut tercetak.';
