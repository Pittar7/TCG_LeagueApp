ALTER TABLE "booster_openings" ADD COLUMN "opened_on" date DEFAULT (now() at time zone 'Europe/Warsaw')::date NOT NULL;--> statement-breakpoint
ALTER TABLE "booster_openings" ADD COLUMN "admin_note" text;--> statement-breakpoint
-- Istniejące wpisy: dzień otwarcia = dzień dodania (czas polski).
UPDATE "booster_openings" SET "opened_on" = ("created_at" at time zone 'Europe/Warsaw')::date;
