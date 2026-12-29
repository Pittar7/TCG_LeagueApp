CREATE TYPE "public"."collection_source" AS ENUM('starter', 'booster', 'correction');--> statement-breakpoint
CREATE TYPE "public"."entry_level" AS ENUM('spectator', 'candidate', 'player');--> statement-breakpoint
CREATE TYPE "public"."entry_status" AS ENUM('pending', 'approved', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."starter_choice_status" AS ENUM('none', 'pending', 'approved', 'returned');--> statement-breakpoint
CREATE TABLE "collection_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"count" integer NOT NULL,
	"source" "collection_source" NOT NULL,
	"source_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_grants_count" CHECK ("collection_grants"."count" <> 0)
);
--> statement-breakpoint
ALTER TABLE "collection_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "player_game_ids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"official_id" text NOT NULL,
	"official_nick" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_game_ids_official_length" CHECK (char_length("player_game_ids"."official_id") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "player_game_ids" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "season_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"level" "entry_level" NOT NULL,
	"status" "entry_status" DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"starter_id" uuid,
	"starter_status" "starter_choice_status" DEFAULT 'none' NOT NULL,
	"starter_decided_by" uuid,
	"starter_decided_at" timestamp with time zone,
	"starter_note" text,
	"seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "season_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "shop_terms_acceptances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"terms_version" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shop_terms_acceptances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "terms_md" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "terms_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "collection_grants" ADD CONSTRAINT "collection_grants_entry_id_season_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."season_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_grants" ADD CONSTRAINT "collection_grants_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_grants" ADD CONSTRAINT "collection_grants_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_ids" ADD CONSTRAINT "player_game_ids_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_game_ids" ADD CONSTRAINT "player_game_ids_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_decided_by_profiles_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_starter_id_starters_id_fk" FOREIGN KEY ("starter_id") REFERENCES "public"."starters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_starter_decided_by_profiles_id_fk" FOREIGN KEY ("starter_decided_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_terms_acceptances" ADD CONSTRAINT "shop_terms_acceptances_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_terms_acceptances" ADD CONSTRAINT "shop_terms_acceptances_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collection_grants_entry_idx" ON "collection_grants" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "collection_grants_card_idx" ON "collection_grants" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_game_ids_profile_game_key" ON "player_game_ids" USING btree ("profile_id","game_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_game_ids_official_key" ON "player_game_ids" USING btree ("game_id",lower("official_id"));--> statement-breakpoint
CREATE UNIQUE INDEX "season_entries_season_profile_key" ON "season_entries" USING btree ("season_id","profile_id");--> statement-breakpoint
CREATE INDEX "season_entries_profile_idx" ON "season_entries" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_terms_acceptances_key" ON "shop_terms_acceptances" USING btree ("profile_id","shop_id","terms_version");