CREATE TYPE "public"."bullet_section" AS ENUM('pembangunan', 'kendala', 'usulan');--> statement-breakpoint
CREATE TYPE "public"."moderation_status" AS ENUM('pending', 'approved', 'rejected', 'failed');--> statement-breakpoint
CREATE TYPE "public"."notulen_type" AS ENUM('pleno_desa_kelompok', '4s_desa', 'pleno_daerah_desa');--> statement-breakpoint
CREATE TYPE "public"."notulen_visibility" AS ENUM('all', 'desa');--> statement-breakpoint
CREATE TYPE "public"."outbox_status" AS ENUM('pending', 'sent', 'failed', 'unknown', 'logged');--> statement-breakpoint
CREATE TYPE "public"."report_event_type" AS ENUM('submitted', 'pulled_back', 'returned', 'approved', 'reopened');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('draft', 'submitted', 'returned', 'approved');--> statement-breakpoint
CREATE TYPE "public"."user_level" AS ENUM('kelompok', 'desa', 'admin');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('penerobos', 'ki', 'ku', 'pengurus');--> statement-breakpoint
CREATE TABLE "kelompok" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"timezone" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kelompok_slug_unique" UNIQUE("slug"),
	CONSTRAINT "kelompok_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"login" text NOT NULL,
	"ip" text NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "message_outbox" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"to_user_id" integer,
	"to_phone" text NOT NULL,
	"body" text NOT NULL,
	"report_id" integer,
	"period_id" integer,
	"status" "outbox_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"send_after" timestamp with time zone DEFAULT now() NOT NULL,
	"attempted_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"provider_message_id" text,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_outbox_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "notulen" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" "notulen_type" NOT NULL,
	"visibility" "notulen_visibility" NOT NULL,
	"year" integer NOT NULL,
	"month" integer NOT NULL,
	"meeting_date" date,
	"title" text NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text DEFAULT 'application/pdf' NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notulen_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "notulen_month_range" CHECK ("notulen"."month" between 1 and 12),
	CONSTRAINT "notulen_desa_only" CHECK ("notulen"."type" = 'pleno_desa_kelompok' or "notulen"."visibility" = 'desa')
);
--> statement-breakpoint
CREATE TABLE "periods" (
	"id" serial PRIMARY KEY NOT NULL,
	"year" integer NOT NULL,
	"month" integer NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"deadline_set_by" integer,
	"closed_at" timestamp with time zone,
	"closed_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "periods_year_month" UNIQUE("year","month"),
	CONSTRAINT "periods_month_range" CHECK ("periods"."month" between 1 and 12),
	CONSTRAINT "periods_year_range" CHECK ("periods"."year" between 2020 and 2100)
);
--> statement-breakpoint
CREATE TABLE "report_bullets" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"section" "bullet_section" NOT NULL,
	"position" integer NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "report_bullets_place" UNIQUE("report_id","section","position"),
	CONSTRAINT "report_bullets_max_five" CHECK ("report_bullets"."position" between 1 and 5),
	CONSTRAINT "report_bullets_length" CHECK (char_length("report_bullets"."body") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "report_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"type" "report_event_type" NOT NULL,
	"from_status" "report_status" NOT NULL,
	"to_status" "report_status" NOT NULL,
	"revision" integer NOT NULL,
	"actor_id" integer NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"report_id" integer NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"caption" text,
	"position" integer DEFAULT 0 NOT NULL,
	"moderation" "moderation_status" DEFAULT 'pending' NOT NULL,
	"moderation_reason" text,
	"moderation_detail" jsonb,
	"moderated_at" timestamp with time zone,
	"uploaded_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_photos_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "report_photos_max_size" CHECK ("report_photos"."size_bytes" between 1 and 10485760)
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"kelompok_id" integer NOT NULL,
	"period_id" integer NOT NULL,
	"status" "report_status" DEFAULT 'draft' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"total_jamaah" integer,
	"hadir_pct" numeric(4, 1),
	"terlambat_pct" numeric(4, 1),
	"izin_pct" numeric(4, 1),
	"tanpa_keterangan_pct" numeric(4, 1),
	"absensi_remarks" text,
	"wajib_infaq" integer,
	"infaq_pct" numeric(4, 1),
	"infaq_remarks" text,
	"dewasa_laki" integer,
	"dewasa_wanita" integer,
	"generus" integer,
	"balita" integer,
	"sensus_remarks" text,
	"pembangunan_none" boolean DEFAULT false NOT NULL,
	"kendala_none" boolean DEFAULT false NOT NULL,
	"usulan_none" boolean DEFAULT false NOT NULL,
	"submitted_at" timestamp with time zone,
	"submitted_by" integer,
	"returned_at" timestamp with time zone,
	"return_note" text,
	"approved_at" timestamp with time zone,
	"approved_by" integer,
	"grace_ends_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"reopened_at" timestamp with time zone,
	"reopened_by" integer,
	"updated_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_kelompok_period" UNIQUE("kelompok_id","period_id"),
	CONSTRAINT "reports_counts_positive" CHECK (least("reports"."total_jamaah", "reports"."wajib_infaq", "reports"."dewasa_laki", "reports"."dewasa_wanita", "reports"."generus", "reports"."balita") >= 0),
	CONSTRAINT "reports_pct_range" CHECK (least("reports"."hadir_pct", "reports"."terlambat_pct", "reports"."izin_pct", "reports"."tanpa_keterangan_pct", "reports"."infaq_pct") >= 0 and greatest("reports"."hadir_pct", "reports"."terlambat_pct", "reports"."izin_pct", "reports"."tanpa_keterangan_pct", "reports"."infaq_pct") <= 100),
	CONSTRAINT "reports_approved_complete" CHECK ("reports"."status" <> 'approved' or ("reports"."approved_at" is not null and "reports"."grace_ends_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"name" text NOT NULL,
	"level" "user_level" NOT NULL,
	"role" "user_role",
	"kelompok_id" integer,
	"phone" text,
	"password_hash" text NOT NULL,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"password_changed_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_username_lower" CHECK ("users"."username" = lower("users"."username")),
	CONSTRAINT "users_phone_digits" CHECK ("users"."phone" is null or "users"."phone" ~ '^[1-9][0-9]{7,14}$'),
	CONSTRAINT "users_kelompok_level" CHECK (("users"."level" = 'kelompok') = ("users"."kelompok_id" is not null)),
	CONSTRAINT "users_role_level" CHECK (case "users"."level" when 'admin' then "users"."role" is null when 'desa' then "users"."role" is not null and "users"."role" in ('ku', 'pengurus') else "users"."role" is not null end)
);
--> statement-breakpoint
ALTER TABLE "message_outbox" ADD CONSTRAINT "message_outbox_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_outbox" ADD CONSTRAINT "message_outbox_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_outbox" ADD CONSTRAINT "message_outbox_period_id_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."periods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notulen" ADD CONSTRAINT "notulen_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periods" ADD CONSTRAINT "periods_deadline_set_by_users_id_fk" FOREIGN KEY ("deadline_set_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periods" ADD CONSTRAINT "periods_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_bullets" ADD CONSTRAINT "report_bullets_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_events" ADD CONSTRAINT "report_events_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_events" ADD CONSTRAINT "report_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_photos" ADD CONSTRAINT "report_photos_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_photos" ADD CONSTRAINT "report_photos_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_kelompok_id_kelompok_id_fk" FOREIGN KEY ("kelompok_id") REFERENCES "public"."kelompok"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_period_id_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."periods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reopened_by_users_id_fk" FOREIGN KEY ("reopened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_kelompok_id_kelompok_id_fk" FOREIGN KEY ("kelompok_id") REFERENCES "public"."kelompok"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "login_attempts_login_idx" ON "login_attempts" USING btree ("login","created_at");--> statement-breakpoint
CREATE INDEX "login_attempts_ip_idx" ON "login_attempts" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX "message_outbox_pending_idx" ON "message_outbox" USING btree ("send_after") WHERE "message_outbox"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "message_outbox_provider_idx" ON "message_outbox" USING btree ("provider_message_id") WHERE "message_outbox"."provider_message_id" is not null;--> statement-breakpoint
CREATE INDEX "notulen_period_idx" ON "notulen" USING btree ("year","month");--> statement-breakpoint
CREATE INDEX "report_events_report_idx" ON "report_events" USING btree ("report_id","created_at");--> statement-breakpoint
CREATE INDEX "report_photos_report_idx" ON "report_photos" USING btree ("report_id","position");--> statement-breakpoint
CREATE INDEX "reports_period_idx" ON "reports" USING btree ("period_id");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "users_kelompok_idx" ON "users" USING btree ("kelompok_id");