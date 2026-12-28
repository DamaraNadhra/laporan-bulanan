CREATE TABLE "report_signatures" (
	"report_id" integer PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"approved_at" timestamp with time zone NOT NULL,
	"signed_by" integer NOT NULL,
	"signer_name" text NOT NULL,
	"signature" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_signatures" ADD CONSTRAINT "report_signatures_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_signatures" ADD CONSTRAINT "report_signatures_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- An answer that admin has changed stays as it is.
UPDATE "faq" SET "answer" = 'KI memeriksa laporan yang sudah dikirim, lalu menekan “Setujui” atau “Kembalikan”. Laporan yang dikembalikan disertai catatan tentang apa yang perlu diperbaiki.

Untuk menyetujui, KI tanda tangan di layar dengan jari atau mouse. Garis sederhana sudah cukup. Dengan papan ketik, tombol panah menggambar garis. Tanda tangannya tampil di lembar laporan bulan itu dan PDF-nya.

Isi laporan baru terlihat oleh desa setelah KI menyetujui.' WHERE "question" = 'Apa yang dilakukan KI?' AND "answer" = 'KI memeriksa laporan yang sudah dikirim, lalu menekan “Setujui” atau “Kembalikan”. Laporan yang dikembalikan disertai catatan tentang apa yang perlu diperbaiki.

Isi laporan baru terlihat oleh desa setelah KI menyetujui.';
