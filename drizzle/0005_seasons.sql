CREATE TYPE "public"."season_format" AS ENUM('collection', 'sealed', 'draft');--> statement-breakpoint
CREATE TYPE "public"."season_status" AS ENUM('draft', 'registration', 'active', 'finished');--> statement-breakpoint
CREATE TYPE "public"."starter_policy" AS ENUM('official', 'custom', 'all');--> statement-breakpoint
CREATE TABLE "season_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"set_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "season_sets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "season_starters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"starter_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "season_starters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "seasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"league_id" uuid NOT NULL,
	"name" text NOT NULL,
	"status" "season_status" DEFAULT 'draft' NOT NULL,
	"format" "season_format" DEFAULT 'collection' NOT NULL,
	"starts_on" date,
	"ends_on" date,
	"starter_policy" "starter_policy" DEFAULT 'official' NOT NULL,
	"require_official_deck_rules" boolean DEFAULT false NOT NULL,
	"rules_md" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seasons_name_length" CHECK (char_length("seasons"."name") between 2 and 80),
	CONSTRAINT "seasons_dates" CHECK ("seasons"."starts_on" is null or "seasons"."ends_on" is null or "seasons"."starts_on" <= "seasons"."ends_on")
);
--> statement-breakpoint
ALTER TABLE "seasons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "season_sets" ADD CONSTRAINT "season_sets_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_sets" ADD CONSTRAINT "season_sets_set_id_card_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."card_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_starters" ADD CONSTRAINT "season_starters_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_starters" ADD CONSTRAINT "season_starters_starter_id_starters_id_fk" FOREIGN KEY ("starter_id") REFERENCES "public"."starters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "season_sets_key" ON "season_sets" USING btree ("season_id","set_id");--> statement-breakpoint
CREATE INDEX "season_sets_set_idx" ON "season_sets" USING btree ("set_id");--> statement-breakpoint
CREATE UNIQUE INDEX "season_starters_key" ON "season_starters" USING btree ("season_id","starter_id");--> statement-breakpoint
CREATE INDEX "season_starters_starter_idx" ON "season_starters" USING btree ("starter_id");--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_league_name_key" ON "seasons" USING btree ("league_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_one_open_per_league" ON "seasons" USING btree ("league_id") WHERE "seasons"."status" in ('registration', 'active');