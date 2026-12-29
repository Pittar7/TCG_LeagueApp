CREATE TYPE "public"."starter_kind" AS ENUM('official', 'custom');--> statement-breakpoint
CREATE TABLE "starter_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"starter_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "starter_cards_count" CHECK ("starter_cards"."count" between 1 and 99)
);
--> statement-breakpoint
ALTER TABLE "starter_cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "starters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"kind" "starter_kind" NOT NULL,
	"shop_id" uuid,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by" uuid,
	CONSTRAINT "starters_kind_shop" CHECK (("starters"."kind" = 'official') = ("starters"."shop_id" is null)),
	CONSTRAINT "starters_name_length" CHECK (char_length("starters"."name") between 2 and 80)
);
--> statement-breakpoint
ALTER TABLE "starters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "starter_cards" ADD CONSTRAINT "starter_cards_starter_id_starters_id_fk" FOREIGN KEY ("starter_id") REFERENCES "public"."starters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starter_cards" ADD CONSTRAINT "starter_cards_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starters" ADD CONSTRAINT "starters_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starters" ADD CONSTRAINT "starters_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starters" ADD CONSTRAINT "starters_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starters" ADD CONSTRAINT "starters_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "starters" ADD CONSTRAINT "starters_archived_by_profiles_id_fk" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "starter_cards_starter_card_key" ON "starter_cards" USING btree ("starter_id","card_id");--> statement-breakpoint
CREATE INDEX "starter_cards_card_idx" ON "starter_cards" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "starters_name_key" ON "starters" USING btree ("game_id",coalesce("shop_id"::text, ''),lower("name"));