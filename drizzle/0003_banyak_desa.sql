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
ALTER TABLE "users" ADD CONSTRAINT "users_desa_level" CHECK (("users"."level" = 'desa') = ("users"."desa_id" is not null));