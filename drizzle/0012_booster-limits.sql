CREATE TYPE "public"."booster_mode" AS ENUM('per_tournament', 'every_weeks');--> statement-breakpoint
CREATE TYPE "public"."booster_reason" AS ENUM('backlog', 'extra', 'other');--> statement-breakpoint
ALTER TYPE "public"."booster_status" ADD VALUE 'pending_admin' BEFORE 'returned';--> statement-breakpoint
CREATE TABLE "tournaments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"name" text,
	"opens_booster_period" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tournaments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "booster_mode" "booster_mode" DEFAULT 'per_tournament' NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "booster_qty" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "seasons" ADD COLUMN "booster_every_weeks" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD COLUMN "needs_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD COLUMN "reason_type" "booster_reason";--> statement-breakpoint
ALTER TABLE "booster_openings" ADD COLUMN "reason_note" text;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD COLUMN "admin_id" uuid;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD COLUMN "admin_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tournaments_season_idx" ON "tournaments" USING btree ("season_id","starts_at");--> statement-breakpoint
ALTER TABLE "booster_openings" ADD CONSTRAINT "booster_openings_admin_id_profiles_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_booster_qty" CHECK ("seasons"."booster_qty" between 1 and 10);--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_booster_every_weeks" CHECK ("seasons"."booster_every_weeks" between 1 and 12);--> statement-breakpoint
ALTER TABLE "booster_openings" ADD CONSTRAINT "booster_openings_admin_required" CHECK (not ("booster_openings"."needs_admin" and "booster_openings"."status" = 'approved' and "booster_openings"."admin_id" is null));