CREATE TYPE "public"."booster_grant_source" AS ENUM('request', 'manual', 'over_limit');--> statement-breakpoint
CREATE TYPE "public"."decision_status" AS ENUM('pending', 'approved', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TABLE "booster_correction_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"correction_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "booster_correction_cards_count" CHECK ("booster_correction_cards"."count" between 1 and 99)
);
--> statement-breakpoint
ALTER TABLE "booster_correction_cards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "booster_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opening_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"by_admin" boolean DEFAULT false NOT NULL,
	"reason" text NOT NULL,
	"status" "decision_status" DEFAULT 'pending' NOT NULL,
	"old_cards" jsonb NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "booster_corrections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "booster_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"qty" integer NOT NULL,
	"source" "booster_grant_source" NOT NULL,
	"note" text NOT NULL,
	"request_id" uuid,
	"opening_id" uuid,
	"granted_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"revoke_note" text,
	CONSTRAINT "booster_grants_qty" CHECK ("booster_grants"."qty" between 1 and 50)
);
--> statement-breakpoint
ALTER TABLE "booster_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "booster_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"qty" integer NOT NULL,
	"reason" text NOT NULL,
	"status" "decision_status" DEFAULT 'pending' NOT NULL,
	"granted_qty" integer,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booster_requests_qty" CHECK ("booster_requests"."qty" between 1 and 10)
);
--> statement-breakpoint
ALTER TABLE "booster_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "booster_correction_cards" ADD CONSTRAINT "booster_correction_cards_correction_id_booster_corrections_id_fk" FOREIGN KEY ("correction_id") REFERENCES "public"."booster_corrections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_correction_cards" ADD CONSTRAINT "booster_correction_cards_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_corrections" ADD CONSTRAINT "booster_corrections_opening_id_booster_openings_id_fk" FOREIGN KEY ("opening_id") REFERENCES "public"."booster_openings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_corrections" ADD CONSTRAINT "booster_corrections_requested_by_profiles_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_corrections" ADD CONSTRAINT "booster_corrections_decided_by_profiles_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_grants" ADD CONSTRAINT "booster_grants_entry_id_season_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."season_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_grants" ADD CONSTRAINT "booster_grants_request_id_booster_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."booster_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_grants" ADD CONSTRAINT "booster_grants_opening_id_booster_openings_id_fk" FOREIGN KEY ("opening_id") REFERENCES "public"."booster_openings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_grants" ADD CONSTRAINT "booster_grants_granted_by_profiles_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_grants" ADD CONSTRAINT "booster_grants_revoked_by_profiles_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_requests" ADD CONSTRAINT "booster_requests_entry_id_season_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."season_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booster_requests" ADD CONSTRAINT "booster_requests_decided_by_profiles_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "booster_correction_cards_key" ON "booster_correction_cards" USING btree ("correction_id","card_id");--> statement-breakpoint
CREATE INDEX "booster_corrections_opening_idx" ON "booster_corrections" USING btree ("opening_id");--> statement-breakpoint
CREATE UNIQUE INDEX "booster_corrections_one_pending" ON "booster_corrections" USING btree ("opening_id") WHERE "booster_corrections"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "booster_grants_entry_idx" ON "booster_grants" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "booster_requests_entry_idx" ON "booster_requests" USING btree ("entry_id");--> statement-breakpoint
CREATE UNIQUE INDEX "booster_requests_one_pending" ON "booster_requests" USING btree ("entry_id") WHERE "booster_requests"."status" = 'pending';