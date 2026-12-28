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
ALTER TABLE "report_signatures" ADD CONSTRAINT "report_signatures_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;