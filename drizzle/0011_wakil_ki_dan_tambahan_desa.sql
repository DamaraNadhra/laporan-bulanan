ALTER TYPE "public"."report_event_type" ADD VALUE 'passed_on';--> statement-breakpoint
CREATE TABLE "desa_additions" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"section" "bullet_section" NOT NULL,
	"body" text NOT NULL,
	"added_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by" integer,
	"changed_at" timestamp with time zone,
	CONSTRAINT "desa_additions_section" CHECK ("desa_additions"."section" in ('usulan', 'kendala', 'lainnya')),
	CONSTRAINT "desa_additions_length" CHECK (char_length("desa_additions"."body") between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "report_events" ADD COLUMN "to_user_id" integer;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "passed_to" integer;--> statement-breakpoint
ALTER TABLE "desa_additions" ADD CONSTRAINT "desa_additions_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "desa_additions" ADD CONSTRAINT "desa_additions_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "desa_additions" ADD CONSTRAINT "desa_additions_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "desa_additions_report_idx" ON "desa_additions" USING btree ("report_id");--> statement-breakpoint
ALTER TABLE "report_events" ADD CONSTRAINT "report_events_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_passed_to_users_id_fk" FOREIGN KEY ("passed_to") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- A Wakil KI decides once a report is passed to him. An answer that admin has changed stays as it is.
UPDATE "faq" SET "answer" = 'Di kelompok:
Penerobos mengisi laporan dan mengirimnya ke KI.
KU, PKU, dan pengurus membantu mengisi, tapi tidak mengirim.
KI memeriksa laporan, lalu menyetujui dengan tanda tangan atau mengembalikannya.
Wakil KI melakukannya kalau KI berhalangan, setelah penerobos meneruskan laporan itu kepadanya. KI tetap bisa memutuskan. Yang lebih dulu memutuskan yang berlaku, dan namanya tertulis di bawah tanda tangan.

Di desa, semua akun melihat hal yang sama: papan desa, laporan yang sudah disetujui, dan notulen.' WHERE "question" = 'Apa tugas penerobos, KI, Wakil KI, KU, dan PKU?' AND "answer" = 'Di kelompok:
Penerobos mengisi laporan dan mengirimnya ke KI.
KU, PKU, dan pengurus membantu mengisi, tapi tidak mengirim.
KI dan Wakil KI memeriksa laporan, lalu menyetujui dengan tanda tangan atau mengembalikannya. Cukup salah satu. Yang lebih dulu memutuskan yang berlaku, dan namanya tertulis di bawah tanda tangan.

Di desa, semua akun melihat hal yang sama: papan desa, laporan yang sudah disetujui, dan notulen.';
