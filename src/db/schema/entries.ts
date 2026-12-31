// Zgłoszenia do sezonu, ID z oficjalnej aplikacji, kolekcja i akceptacje regulaminu.

import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";
import { cards } from "./cards";
import { profiles } from "./people";
import { seasons } from "./seasons";
import { starters } from "./starters";
import { games, shops } from "./structure";

/** ID i nick z oficjalnej aplikacji gry, osobno dla każdej gry. ID unikalne w grze. */
export const playerGameIds = pgTable(
  "player_game_ids",
  {
    id: id(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    officialId: text("official_id").notNull(),
    officialNick: text("official_nick"),
    // Ostatnia zmiana ID albo nicku z oficjalnej aplikacji przez gracza (raz na sezon gry, 10.6).
    // Pierwsze wpisanie i poprawka admina jej nie ustawiają.
    changedAt: timestamp("changed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("player_game_ids_profile_game_key").on(t.profileId, t.gameId),
    uniqueIndex("player_game_ids_official_key").on(t.gameId, sql`lower(${t.officialId})`),
    check("player_game_ids_official_length", sql`char_length(${t.officialId}) between 1 and 40`),
  ],
).enableRLS();

// spectator: widz (nie gra), candidate: gracz bez zatwierdzonej talii, player: gracz.
export const entryLevelEnum = pgEnum("entry_level", ["spectator", "candidate", "player"]);
export const entryStatusEnum = pgEnum("entry_status", [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
]);
export const starterChoiceStatusEnum = pgEnum("starter_choice_status", [
  "none",
  "pending",
  "approved",
  "returned",
]);

/**
 * Zgłoszenie do sezonu. Jedno na osobę w sezonie: po wycofaniu albo odrzuceniu
 * ponowne zgłoszenie używa tego samego wiersza. To zgłoszenie jest też kolekcją gracza.
 */
export const seasonEntries = pgTable(
  "season_entries",
  {
    id: id(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    level: entryLevelEnum("level").notNull(),
    status: entryStatusEnum("status").notNull().default("pending"),
    decidedBy: uuid("decided_by").references(() => profiles.id, { onDelete: "restrict" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    // Wybrana talia startowa i jej zatwierdzenie (osobno od zgłoszenia).
    starterId: uuid("starter_id").references(() => starters.id, { onDelete: "restrict" }),
    starterStatus: starterChoiceStatusEnum("starter_status").notNull().default("none"),
    starterDecidedBy: uuid("starter_decided_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    starterDecidedAt: timestamp("starter_decided_at", { withTimezone: true }),
    starterNote: text("starter_note"),
    // „Moje kolory” gracza do postępu kolekcji. Puste: frakcje talii startowej.
    // Gracz zmienia je w dowolnym momencie (np. gdy w połowie sezonu zmienia kolory talii).
    myColors: text("my_colors").array(),
    // Kiedy admin oznaczył nowego widza jako „widziany” (powiadomienie w Panelu).
    seenAt: timestamp("seen_at", { withTimezone: true }),
    // Kto dodał zgłoszenie za gracza (Panel → Gracze → „Dodaj do sezonu”). Puste, gdy zgłosił się sam.
    addedBy: uuid("added_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("season_entries_season_profile_key").on(t.seasonId, t.profileId),
    index("season_entries_profile_idx").on(t.profileId),
  ],
).enableRLS();

export const collectionSourceEnum = pgEnum("collection_source", [
  "starter",
  "booster",
  "correction",
]);

/**
 * Karty dopisane do kolekcji gracza w sezonie. Kolekcja to suma wpisów, a historia
 * zostaje (specyfikacja 12.28). Korekta może mieć liczbę ujemną.
 */
export const collectionGrants = pgTable(
  "collection_grants",
  {
    id: id(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => seasonEntries.id, { onDelete: "restrict" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    count: integer("count").notNull(),
    source: collectionSourceEnum("source").notNull(),
    // Np. talia startowa albo booster, z którego pochodzą karty.
    sourceId: uuid("source_id"),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("collection_grants_entry_idx").on(t.entryId),
    index("collection_grants_card_idx").on(t.cardId),
    check("collection_grants_count", sql`${t.count} <> 0`),
  ],
).enableRLS();

/** Akceptacja regulaminu sklepu w konkretnej wersji (data zmiany regulaminu). */
export const shopTermsAcceptances = pgTable(
  "shop_terms_acceptances",
  {
    id: id(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "restrict" }),
    termsVersion: timestamp("terms_version", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("shop_terms_acceptances_key").on(t.profileId, t.shopId, t.termsVersion)],
).enableRLS();
