CREATE TYPE "public"."card_import_status" AS ENUM('preview', 'applied', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."source_status" AS ENUM('active', 'missing');--> statement-breakpoint
CREATE TABLE "card_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"status" "card_import_status" DEFAULT 'preview' NOT NULL,
	"source" text NOT NULL,
	"base_fingerprint" text NOT NULL,
	"summary" jsonb NOT NULL,
	"changes" jsonb NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_by" uuid,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "card_imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "card_printings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"card_id" uuid NOT NULL,
	"set_id" uuid NOT NULL,
	"key" text NOT NULL,
	"external_id" text NOT NULL,
	"print_number" text NOT NULL,
	"finish" text NOT NULL,
	"variant" text NOT NULL,
	"artist" text DEFAULT '' NOT NULL,
	"image_url" text,
	"image_large_url" text,
	"is_starter_card" boolean DEFAULT false NOT NULL,
	"status" "source_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "card_printings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "card_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"release_date" date,
	"is_public" boolean DEFAULT true NOT NULL,
	"status" "source_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "card_sets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"name" text NOT NULL,
	"card_type" text NOT NULL,
	"colors" text[] NOT NULL,
	"rarity" text NOT NULL,
	"cost" integer,
	"rules_text" text DEFAULT '' NOT NULL,
	"rules_plain" text DEFAULT '' NOT NULL,
	"flavor_text" text DEFAULT '' NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "source_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "card_imports" ADD CONSTRAINT "card_imports_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_imports" ADD CONSTRAINT "card_imports_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_imports" ADD CONSTRAINT "card_imports_finished_by_profiles_id_fk" FOREIGN KEY ("finished_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_printings" ADD CONSTRAINT "card_printings_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_printings" ADD CONSTRAINT "card_printings_set_id_card_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."card_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_sets" ADD CONSTRAINT "card_sets_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_imports_game_created_idx" ON "card_imports" USING btree ("game_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "card_printings_set_key_key" ON "card_printings" USING btree ("set_id","key");--> statement-breakpoint
CREATE INDEX "card_printings_card_idx" ON "card_printings" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "card_sets_game_code_key" ON "card_sets" USING btree ("game_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "cards_game_name_key" ON "cards" USING btree ("game_id","name");--> statement-breakpoint
CREATE INDEX "cards_game_type_idx" ON "cards" USING btree ("game_id","card_type");--> statement-breakpoint
CREATE INDEX "cards_game_rarity_idx" ON "cards" USING btree ("game_id","rarity");