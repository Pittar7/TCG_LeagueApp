ALTER TABLE "profiles" ADD COLUMN "nickname_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "appearance" jsonb;--> statement-breakpoint
ALTER TABLE "player_game_ids" ADD COLUMN "changed_at" timestamp with time zone;