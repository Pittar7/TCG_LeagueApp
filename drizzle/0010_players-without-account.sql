ALTER TABLE "profiles" ADD COLUMN "managed_by_shop_id" uuid;--> statement-breakpoint
ALTER TABLE "season_entries" ADD COLUMN "added_by" uuid;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_managed_by_shop_id_shops_id_fk" FOREIGN KEY ("managed_by_shop_id") REFERENCES "public"."shops"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_entries" ADD CONSTRAINT "season_entries_added_by_profiles_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;