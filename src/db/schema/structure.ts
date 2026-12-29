// Struktura aplikacji: gry, sklepy i ligi.
// Liga to połączenie sklepu i gry. Sezony należą do ligi (krok 3).

import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";

export const games = pgTable(
  "games",
  {
    id: id(),
    // Krótki identyfikator używany w kodzie i adresach, np. "eoa".
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    // Link do oficjalnych zasad gry. Aplikacja ich nie kopiuje.
    rulesUrl: text("rules_url"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("games_slug_key").on(t.slug)],
).enableRLS();

export const shops = pgTable(
  "shops",
  {
    id: id(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    // Kolor akcentu ligi w formacie #RRGGBB. Puste oznacza kolor aplikacji.
    accentColor: text("accent_color"),
    // Ścieżka do logo w Storage. Puste oznacza brak logo.
    logoPath: text("logo_path"),
    // Regulamin sklepu w Markdownie. Pusty: sklep nie ma regulaminu i gracz go nie akceptuje.
    termsMd: text("terms_md").notNull().default(""),
    // Wersja regulaminu: data ostatniej zmiany treści. Akceptacja dotyczy konkretnej wersji.
    termsUpdatedAt: timestamp("terms_updated_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("shops_slug_key").on(t.slug),
    check("shops_accent_color_hex", sql`${t.accentColor} ~ '^#[0-9a-fA-F]{6}$'`),
  ],
).enableRLS();

export const leagues = pgTable(
  "leagues",
  {
    id: id(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "restrict" }),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("leagues_shop_slug_key").on(t.shopId, t.slug)],
).enableRLS();
