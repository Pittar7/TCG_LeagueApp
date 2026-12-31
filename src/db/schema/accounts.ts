// Akceptacje regulaminu aplikacji i polityki prywatności (specyfikacja 12.7, 12.61).
// Każda wersja dokumentu ma datę; akceptacja jest zapisana dla profilu i wersji.

import { pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";
import { profiles } from "./people";

export const appTermsAcceptances = pgTable(
  "app_terms_acceptances",
  {
    id: id(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    // Wersja regulaminu (data, np. 2026-12-31) z src/config/legal.ts.
    version: text("version").notNull(),
    acceptedAt: createdAt(),
  },
  (t) => [uniqueIndex("app_terms_acceptances_key").on(t.profileId, t.version)],
).enableRLS();
