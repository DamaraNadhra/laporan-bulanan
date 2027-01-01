CREATE TABLE "bot_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"message_hash" text NOT NULL,
	"sender_hash" text NOT NULL,
	"user_id" integer,
	"in_group" boolean NOT NULL,
	"request" text,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_questions_message_hash_unique" UNIQUE("message_hash")
);
--> statement-breakpoint
ALTER TABLE "bot_questions" ADD CONSTRAINT "bot_questions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bot_questions_sender_idx" ON "bot_questions" USING btree ("sender_hash","created_at");--> statement-breakpoint
CREATE INDEX "bot_questions_time_idx" ON "bot_questions" USING btree ("created_at");