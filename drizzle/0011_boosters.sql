CREATE TYPE "public"."booster_status" AS ENUM('pending_witness', 'returned', 'approved', 'withdrawn');--> statement-breakpoint
CREATE TABLE "booster_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opening_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "booster_cards_count" CHECK ("booster_cards"."count" between 1 and 99)
);
--> statement-breakpoint
ALTER TABLE "booster_cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "booster_openings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"set_id" uuid NOT NULL,
	"pack_count" integer DEFAULT 1 NOT NULL,
	"status" "booster_status" DEFAULT 'pending_witness' NOT NULL,
	"witness_id" uuid,
	"witnessed_at" timestamp with time zone,
	"return_note" text,
	"added_by" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booster_openings_pack_count" CHECK ("booster_openings"."pack_count" between 1 and 24)
);
--> statement-breakpoint
ALTER TABLE "booster_openings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "booster_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opening_id" uuid NOT NULL,
	"path" text NOT NULL,
	"content_type" text NOT NULL,
	"bytes" integer NOT NULL,
	"caption" text,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "booster_photos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "booster_cards" ADD CONSTRAINT "booster_cards_opening_id_booster_openings_id_fk" FOREIGN KEY ("opening_id") REFERENCES "public"."booster_openings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_cards" ADD CONSTRAINT "booster_cards_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD CONSTRAINT "booster_openings_entry_id_season_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."season_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD CONSTRAINT "booster_openings_set_id_card_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."card_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD CONSTRAINT "booster_openings_witness_id_profiles_id_fk" FOREIGN KEY ("witness_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD CONSTRAINT "booster_openings_added_by_profiles_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_photos" ADD CONSTRAINT "booster_photos_opening_id_booster_openings_id_fk" FOREIGN KEY ("opening_id") REFERENCES "public"."booster_openings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_photos" ADD CONSTRAINT "booster_photos_uploaded_by_profiles_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "booster_cards_opening_card_key" ON "booster_cards" USING btree ("opening_id","card_id");--> statement-breakpoint
CREATE INDEX "booster_openings_entry_idx" ON "booster_openings" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "booster_openings_status_idx" ON "booster_openings" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "booster_photos_path_key" ON "booster_photos" USING btree ("path");--> statement-breakpoint
CREATE INDEX "booster_photos_opening_idx" ON "booster_photos" USING btree ("opening_id");