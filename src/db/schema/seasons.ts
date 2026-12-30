// Sezony lig: ustawienia, dozwolone dodatki i dostępne talie startowe.
// Zasady sezonu można zmieniać w każdej chwili (z powodem w logu poza szkicem).
// Zmiana działa na nowe zgłoszenia, zatwierdzeni gracze zostają przy swoich kartach.

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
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
import { cardSets } from "./cards";
import { profiles } from "./people";
import { starters } from "./starters";
import { leagues } from "./structure";

export const seasonStatusEnum = pgEnum("season_status", [
  "draft",
  "registration",
  "active",
  "finished",
]);

// collection: liga kolekcjonerska (kolekcja, boostery, talie). sealed i draft dojdą później.
export const seasonFormatEnum = pgEnum("season_format", ["collection", "sealed", "draft"]);

// Jakie talie startowe są dozwolone: tylko oficjalne, tylko gotowe talie sklepu albo wszystkie.
export const starterPolicyEnum = pgEnum("starter_policy", ["official", "custom", "all"]);

// Podstawowa reguła boosterów: X na okres między turniejami albo X co N tygodni (5.3).
export const boosterModeEnum = pgEnum("booster_mode", ["per_tournament", "every_weeks"]);

export const seasons = pgTable(
  "seasons",
  {
    id: id(),
    leagueId: uuid("league_id")
      .notNull()
      .references(() => leagues.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    status: seasonStatusEnum("status").notNull().default("draft"),
    format: seasonFormatEnum("format").notNull().default("collection"),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    starterPolicy: starterPolicyEnum("starter_policy").notNull().default("official"),
    requireOfficialDeckRules: boolean("require_official_deck_rules").notNull().default(false),
    // Zasady sezonu w Markdownie (bez HTML).
    rulesMd: text("rules_md").notNull().default(""),
    boosterMode: boosterModeEnum("booster_mode").notNull().default("per_tournament"),
    boosterQty: integer("booster_qty").notNull().default(1),
    boosterEveryWeeks: integer("booster_every_weeks").notNull().default(2),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    updatedBy: uuid("updated_by").references(() => profiles.id, { onDelete: "restrict" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("seasons_league_name_key").on(t.leagueId, sql`lower(${t.name})`),
    // W lidze naraz tylko jeden sezon w zapisach albo w trakcie.
    uniqueIndex("seasons_one_open_per_league")
      .on(t.leagueId)
      .where(sql`${t.status} in ('registration', 'active')`),
    check("seasons_name_length", sql`char_length(${t.name}) between 2 and 80`),
    check("seasons_booster_qty", sql`${t.boosterQty} between 1 and 10`),
    check("seasons_booster_every_weeks", sql`${t.boosterEveryWeeks} between 1 and 12`),
    check(
      "seasons_dates",
      sql`${t.startsOn} is null or ${t.endsOn} is null or ${t.startsOn} <= ${t.endsOn}`,
    ),
  ],
).enableRLS();

/** Dodatki dozwolone w sezonie (pula kart, kolekcja, talie). */
export const seasonSets = pgTable(
  "season_sets",
  {
    id: id(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    setId: uuid("set_id")
      .notNull()
      .references(() => cardSets.id, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("season_sets_key").on(t.seasonId, t.setId),
    index("season_sets_set_idx").on(t.setId),
  ],
).enableRLS();

/**
 * Talie startowe wybrane przez admina. Dostępne dla graczy są te, które pasują też
 * do zasady starter_policy i nie są zarchiwizowane (src/server/seasons/rules.ts).
 */
export const seasonStarters = pgTable(
  "season_starters",
  {
    id: id(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    starterId: uuid("starter_id")
      .notNull()
      .references(() => starters.id, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("season_starters_key").on(t.seasonId, t.starterId),
    index("season_starters_starter_idx").on(t.starterId),
  ],
).enableRLS();
