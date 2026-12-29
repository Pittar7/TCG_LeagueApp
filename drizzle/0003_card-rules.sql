CREATE TYPE "public"."card_rule_kind" AS ENUM('card_field', 'hide_card', 'skip_set');--> statement-breakpoint
CREATE TABLE "card_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"kind" "card_rule_kind" NOT NULL,
	"target" text NOT NULL,
	"field" text,
	"value" jsonb,
	"reason" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	CONSTRAINT "card_rules_reason_length" CHECK (char_length(trim("card_rules"."reason")) >= 3),
	CONSTRAINT "card_rules_field" CHECK (("card_rules"."kind" = 'card_field') = ("card_rules"."field" is not null))
);
--> statement-breakpoint
ALTER TABLE "card_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "card_rules" ADD CONSTRAINT "card_rules_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_rules" ADD CONSTRAINT "card_rules_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_rules" ADD CONSTRAINT "card_rules_revoked_by_profiles_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "card_rules_active_key" ON "card_rules" USING btree ("game_id","kind","target",coalesce("field", '')) WHERE "card_rules"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "card_rules_game_idx" ON "card_rules" USING btree ("game_id");