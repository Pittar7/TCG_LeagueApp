// Karty gier: dodatki, karty, wydania i historia importów.
// Karta to wszystko, co jest takie samo we wszystkich wydaniach jednej nazwy.
// Wydanie to konkretny druk: dodatek, numer, wykończenie, wariant, grafika.
// Nic nie jest usuwane: karta, której źródło już nie podaje, dostaje status "missing",
// bo może być w czyjejś kolekcji.

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";
import { profiles } from "./people";
import { games } from "./structure";

const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const sourceStatusEnum = pgEnum("source_status", ["active", "missing"]);

export const cardSets = pgTable(
  "card_sets",
  {
    id: id(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    releaseDate: date("release_date"),
    isPublic: boolean("is_public").notNull().default(true),
    status: sourceStatusEnum("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("card_sets_game_code_key").on(t.gameId, t.code)],
).enableRLS();

export const cards = pgTable(
  "cards",
  {
    id: id(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    // Nazwa w adresie strony karty, liczona przez bazę z nazwy, np. "abandon-the-lab".
    // Litery spoza a–z są pomijane, co wystarcza dla nazw kart EoA.
    slug: text("slug")
      .notNull()
      .generatedAlwaysAs(
        sql`trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g'))`,
      ),
    // Pola wspólne dla gier, używane w filtrach Bazy kart.
    cardType: text("card_type").notNull(),
    colors: text("colors").array().notNull(),
    rarity: text("rarity").notNull(),
    // Pusty koszt: brak kosztu albo wartość zmienna (szczegóły w attributes).
    cost: integer("cost"),
    rulesText: text("rules_text").notNull().default(""),
    // Tekst zasad bez znaczników, do wyszukiwania.
    rulesPlain: text("rules_plain").notNull().default(""),
    flavorText: text("flavor_text").notNull().default(""),
    // Cechy zależne od gry, w formacie ustalonym przez moduł gry.
    attributes: jsonb("attributes").notNull().default({}),
    status: sourceStatusEnum("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("cards_game_name_key").on(t.gameId, t.name),
    uniqueIndex("cards_game_slug_key").on(t.gameId, t.slug),
    index("cards_game_type_idx").on(t.gameId, t.cardType),
    index("cards_game_rarity_idx").on(t.gameId, t.rarity),
  ],
).enableRLS();

export const cardPrintings = pgTable(
  "card_printings",
  {
    id: id(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    setId: uuid("set_id")
      .notNull()
      .references(() => cardSets.id, { onDelete: "restrict" }),
    // Unikalny klucz wydania ze źródła, np. "IMP|IMP087|foil|normal".
    key: text("key").notNull(),
    // Identyfikator ze źródła (w EoA cardId). Nie musi być unikalny.
    externalId: text("external_id").notNull(),
    printNumber: text("print_number").notNull(),
    finish: text("finish").notNull(),
    variant: text("variant").notNull(),
    artist: text("artist").notNull().default(""),
    imageUrl: text("image_url"),
    imageLargeUrl: text("image_large_url"),
    isStarterCard: boolean("is_starter_card").notNull().default(false),
    status: sourceStatusEnum("status").notNull().default("active"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("card_printings_set_key_key").on(t.setId, t.key),
    index("card_printings_card_idx").on(t.cardId),
  ],
).enableRLS();

export const cardImportStatusEnum = pgEnum("card_import_status", [
  "preview",
  "applied",
  "cancelled",
]);

// Import kart: najpierw podgląd ze wszystkimi zmianami, potem osobny zapis.
// base_fingerprint to odcisk stanu bazy z chwili podglądu. Jeśli baza się zmieniła,
// zapis jest odrzucany i trzeba zrobić nowy podgląd.
export const cardImports = pgTable(
  "card_imports",
  {
    id: id(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    status: cardImportStatusEnum("status").notNull().default("preview"),
    // Skąd dane, np. "eoa-api" albo "eoa-api (pliki z tmp/eoa-api/...)".
    source: text("source").notNull(),
    baseFingerprint: text("base_fingerprint").notNull(),
    summary: jsonb("summary").notNull(),
    changes: jsonb("changes").notNull(),
    warnings: jsonb("warnings").notNull().default([]),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    finishedBy: uuid("finished_by").references(() => profiles.id, { onDelete: "restrict" }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("card_imports_game_created_idx").on(t.gameId, t.createdAt)],
).enableRLS();

export const cardRuleKindEnum = pgEnum("card_rule_kind", ["card_field", "hide_card", "skip_set"]);

// Trwałe reguły admina nałożone na dane ze źródła (specyfikacja 12.43):
// - card_field: poprawka jednego pola karty (target = nazwa karty, field = pole, value = nowa wartość),
// - hide_card: ukrycie karty (target = nazwa karty),
// - skip_set: pomijanie dodatku przy imporcie (target = kod dodatku).
// Reguł nie usuwamy, tylko odwołujemy (revoked_at), żeby została historia.
export const cardRules = pgTable(
  "card_rules",
  {
    id: id(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    kind: cardRuleKindEnum("kind").notNull(),
    target: text("target").notNull(),
    field: text("field"),
    value: jsonb("value"),
    reason: text("reason").notNull(),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => profiles.id, { onDelete: "restrict" }),
  },
  (t) => [
    // Najwyżej jedna obowiązująca reguła tego samego rodzaju na to samo pole.
    uniqueIndex("card_rules_active_key")
      .on(t.gameId, t.kind, t.target, sql`coalesce(${t.field}, '')`)
      .where(sql`${t.revokedAt} is null`),
    index("card_rules_game_idx").on(t.gameId),
    check("card_rules_reason_length", sql`char_length(trim(${t.reason})) >= 3`),
    check("card_rules_field", sql`(${t.kind} = 'card_field') = (${t.field} is not null)`),
  ],
).enableRLS();
