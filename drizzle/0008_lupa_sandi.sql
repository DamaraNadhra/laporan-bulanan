CREATE TABLE "password_resets" (
	"id" serial PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"login" text NOT NULL,
	"ip" text NOT NULL,
	"phone" text,
	"user_id" integer,
	"code_hash" text,
	"tries" integer DEFAULT 0 NOT NULL,
	"verified_at" timestamp with time zone,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "password_resets_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "password_resets_login_idx" ON "password_resets" USING btree ("login","created_at");--> statement-breakpoint
CREATE INDEX "password_resets_ip_idx" ON "password_resets" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX "password_resets_phone_idx" ON "password_resets" USING btree ("phone","created_at");--> statement-breakpoint
-- An answer that admin has changed stays as it is.
UPDATE "faq" SET "answer" = 'Di halaman masuk, tekan “Lupa kata sandi?”, lalu tulis user ID atau nomor HP Anda. Kode 6 angka dikirim ke WhatsApp nomor yang terdaftar di akun Anda. Tulis kodenya, lalu buat kata sandi baru. Jangan berikan kode itu kepada siapa pun.

Kalau kodenya tidak masuk atau nomor HP Anda belum terdaftar, minta admin membuatkan kata sandi baru. Akun admin tidak bisa memakai kode WhatsApp.

Setelah 5 kali salah kata sandi, Anda perlu menunggu 15 menit sebelum bisa mencoba lagi, atau membuat kata sandi baru dengan kode.

Kalau tertulis bahwa akun Anda sedang diblokir, kata sandinya tidak perlu diganti. Minta admin membuka blokirnya.' WHERE "question" = 'Bagaimana kalau saya lupa kata sandi?' AND "answer" = 'Minta admin membuatkan kata sandi baru.

Setelah 5 kali salah, Anda perlu menunggu 15 menit sebelum bisa mencoba lagi.

Kalau tertulis bahwa akun Anda sedang diblokir, kata sandinya tidak perlu diganti. Minta admin membuka blokirnya.';
