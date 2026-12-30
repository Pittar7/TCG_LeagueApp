ALTER TABLE "leagues" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "leagues" ADD CONSTRAINT "leagues_slug_format" CHECK ("leagues"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');--> statement-breakpoint
ALTER TABLE "leagues" ADD CONSTRAINT "leagues_name_length" CHECK (char_length("leagues"."name") between 2 and 80);