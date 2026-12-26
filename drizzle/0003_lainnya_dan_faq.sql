ALTER TYPE "public"."bullet_section" ADD VALUE 'lainnya';--> statement-breakpoint
ALTER TYPE "public"."report_item" ADD VALUE 'lainnya';--> statement-breakpoint
CREATE TABLE "faq" (
	"id" serial PRIMARY KEY NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faq_question_length" CHECK (char_length("faq"."question") between 1 and 150),
	CONSTRAINT "faq_answer_length" CHECK (char_length("faq"."answer") between 1 and 1500)
);
--> statement-breakpoint
ALTER TABLE "faq" ADD CONSTRAINT "faq_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;