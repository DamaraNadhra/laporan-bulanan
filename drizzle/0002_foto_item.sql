CREATE TYPE "public"."report_item" AS ENUM('absensi', 'infaq', 'sensus', 'pembangunan', 'kendala', 'usulan');--> statement-breakpoint
ALTER TABLE "report_photos" ADD COLUMN "item" "report_item";