// Akceptacje regulaminu aplikacji i polityki prywatności (specyfikacja 12.7, 12.61).
// Każda wersja dokumentu ma datę; akceptacja jest zapisana dla profilu i wersji.

import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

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

// Konta powiązane (specyfikacja 12.51, 12.63): konta dodane do przełącznika na jednym urządzeniu
// należą do jednej osoby. Zasada „nie zatwierdzasz sam siebie” obejmuje też konta powiązane.
// Para zapisana raz, w kolejności (mniejszy identyfikator, większy). Rozłącza tylko admin główny;
// wpis zostaje z datą i powodem, a ponowne dodanie na urządzeniu łączy konta znowu.
export const accountLinks = pgTable(
  "account_links",
  {
    id: id(),
    profileLow: uuid("profile_low")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    profileHigh: uuid("profile_high")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    // Kto dodał drugie konto na urządzeniu (jeden z pary)
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => profiles.id, { onDelete: "restrict" }),
    revokeReason: text("revoke_reason"),
  },
  (t) => [
    uniqueIndex("account_links_pair_key").on(t.profileLow, t.profileHigh),
    check("account_links_order", sql`${t.profileLow} < ${t.profileHigh}`),
  ],
).enableRLS();

// Kody do przejęcia profilu bez konta (specyfikacja 12.32, 12.64). Kod widać tylko raz przy
// generowaniu; w bazie jest wyłącznie jego skrót SHA-256. Jednorazowy, ważny 7 dni, nowy kod
// unieważnia poprzedni.
export const profileClaimCodes = pgTable(
  "profile_claim_codes",
  {
    id: id(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    codeHash: text("code_hash").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("profile_claim_codes_hash_key").on(t.codeHash)],
).enableRLS();

// Nieudane próby wpisania kodu (limit prób na adres, 12.64). Klucz to skrót adresu IP.
export const claimAttempts = pgTable("claim_attempts", {
  id: id(),
  key: text("key").notNull(),
  createdAt: createdAt(),
}).enableRLS();
