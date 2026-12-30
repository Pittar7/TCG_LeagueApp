// Talie graczy: prywatne, należą do gracza i gry (nie do sezonu), więc jedną talię
// można porównać z kolekcją z dowolnego sezonu. Skład liczony po nazwach kart.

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
import { games } from "./structure";

export const decks = pgTable(
  "decks",
  {
    id: id(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Nazwa unikalna wśród talii gracza w grze.
    uniqueIndex("decks_profile_game_name_key").on(t.profileId, t.gameId, sql`lower(${t.name})`),
    check("decks_name_length", sql`char_length(${t.name}) between 1 and 80`),
  ],
).enableRLS();

export const deckSectionEnum = pgEnum("deck_section", ["main", "sideboard"]);

export const deckCards = pgTable(
  "deck_cards",
  {
    id: id(),
    deckId: uuid("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    section: deckSectionEnum("section").notNull(),
    count: integer("count").notNull(),
  },
  (t) => [
    uniqueIndex("deck_cards_key").on(t.deckId, t.cardId, t.section),
    index("deck_cards_card_idx").on(t.cardId),
    check("deck_cards_count", sql`${t.count} between 1 and 99`),
  ],
).enableRLS();
