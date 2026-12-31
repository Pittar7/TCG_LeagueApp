// Ludzie i role: profile graczy oraz uprawnienia adminów.

import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";
import { games, shops } from "./structure";

// Profil gracza. Może istnieć bez konta: gracz bez aplikacji (specyfikacja 12.9),
// profil przygotowany przez admina (12.32) i konto testowe do czasu kroku 5.
// Podpięcie konta to ustawienie auth_user_id, bez kopiowania danych.
export const profiles = pgTable(
  "profiles",
  {
    id: id(),
    // Nick w aplikacji, wspólny dla wszystkich gier. Unikalny bez względu na wielkość liter.
    nickname: text("nickname").notNull(),
    // Imię i nazwisko są opcjonalne. Publicznie widać je tylko za zgodą gracza.
    realName: text("real_name"),
    showRealName: boolean("show_real_name").notNull().default(false),
    // Admin może wymusić zmianę nicku przy następnym logowaniu (nie edytuje go sam).
    nicknameChangeRequired: boolean("nickname_change_required").notNull().default(false),
    // Ostatnia zmiana nicku przez gracza (limit raz na sezon, 10.6). Zmiana wymuszona i zmiana
    // przy rejestracji jej nie ustawiają.
    nicknameChangedAt: timestamp("nickname_changed_at", { withTimezone: true }),
    // Ustawienia wyglądu zapisane przy koncie (12.8): motyw, kontrast, rozmiar tekstu, tła.
    // Kształt i wartości domyślne w src/lib/appearance.ts.
    appearance: jsonb("appearance").$type<Record<string, unknown>>(),
    // Konto w Supabase Auth. Puste, dopóki profil nie jest podpięty do konta.
    // Klucz obcy do auth.users dojdzie w kroku 5, razem z logowaniem.
    authUserId: uuid("auth_user_id"),
    // Konto testowe, dostępne tylko przez przełącznik w trybie deweloperskim.
    isTestAccount: boolean("is_test_account").notNull().default(false),
    // Kto założył profil, gdy zrobił to admin. Puste przy samodzielnej rejestracji.
    createdBy: uuid("created_by").references((): AnyPgColumn => profiles.id, {
      onDelete: "restrict",
    }),
    // Sklep, który założył profil gracza bez konta (12.9) i nim zarządza.
    // Taki profil widzi i zmienia tylko ten sklep. Puste przy zwykłym koncie.
    managedByShopId: uuid("managed_by_shop_id").references(() => shops.id, {
      onDelete: "restrict",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("profiles_nickname_key").on(sql`lower(${t.nickname})`),
    uniqueIndex("profiles_auth_user_id_key").on(t.authUserId),
    check("profiles_nickname_length", sql`char_length(${t.nickname}) between 2 and 32`),
  ],
).enableRLS();

export const roleEnum = pgEnum("role", ["main_admin", "organizer", "helper"]);

// Nadane role. Rola nie jest usuwana, tylko odbierana (revoked_at), żeby została historia.
// Admin główny działa w całej aplikacji. Organizator i admin pomocniczy działają w sklepie,
// opcjonalnie tylko w jednej grze. Okres valid_from–valid_to jest opcjonalny.
export const roleGrants = pgTable(
  "role_grants",
  {
    id: id(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    role: roleEnum("role").notNull(),
    shopId: uuid("shop_id").references(() => shops.id, { onDelete: "restrict" }),
    gameId: uuid("game_id").references(() => games.id, { onDelete: "restrict" }),
    validFrom: date("valid_from"),
    validTo: date("valid_to"),
    grantedBy: uuid("granted_by").references(() => profiles.id, { onDelete: "restrict" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => profiles.id, { onDelete: "restrict" }),
  },
  (t) => [
    index("role_grants_profile_idx").on(t.profileId),
    check(
      "role_grants_scope",
      sql`(${t.role} = 'main_admin' and ${t.shopId} is null and ${t.gameId} is null)
        or (${t.role} <> 'main_admin' and ${t.shopId} is not null)`,
    ),
    check(
      "role_grants_period",
      sql`${t.validFrom} is null or ${t.validTo} is null or ${t.validFrom} <= ${t.validTo}`,
    ),
  ],
).enableRLS();
