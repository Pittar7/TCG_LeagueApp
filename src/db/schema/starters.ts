// Talie startowe: oficjalne startery wydawcy i gotowe talie sklepów.
// Skład liczony jest po nazwach kart: foil i alternatywna grafika to ta sama karta.
// Talii użytej w sezonie się nie usuwa, tylko archiwizuje. Kolekcja gracza dostaje
// kopię składu przy zatwierdzeniu, więc późniejsza zmiana szablonu jej nie zmienia.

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
import { games, shops } from "./structure";

// official: oficjalny starter, wspólny dla gry (bez sklepu).
// custom: gotowa talia sklepu, nieoficjalna.
export const starterKindEnum = pgEnum("starter_kind", ["official", "custom"]);

export const starters = pgTable(
  "starters",
  {
    id: id(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "restrict" }),
    kind: starterKindEnum("kind").notNull(),
    shopId: uuid("shop_id").references(() => shops.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    updatedBy: uuid("updated_by").references(() => profiles.id, { onDelete: "restrict" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: uuid("archived_by").references(() => profiles.id, { onDelete: "restrict" }),
  },
  (t) => [
    // Nazwa unikalna w grze dla oficjalnych i w sklepie dla gotowych talii.
    uniqueIndex("starters_name_key").on(
      t.gameId,
      sql`coalesce(${t.shopId}::text, '')`,
      sql`lower(${t.name})`,
    ),
    check("starters_kind_shop", sql`(${t.kind} = 'official') = (${t.shopId} is null)`),
    check("starters_name_length", sql`char_length(${t.name}) between 2 and 80`),
  ],
).enableRLS();

export const starterCards = pgTable(
  "starter_cards",
  {
    id: id(),
    starterId: uuid("starter_id")
      .notNull()
      .references(() => starters.id, { onDelete: "restrict" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    count: integer("count").notNull(),
  },
  (t) => [
    uniqueIndex("starter_cards_starter_card_key").on(t.starterId, t.cardId),
    index("starter_cards_card_idx").on(t.cardId),
    check("starter_cards_count", sql`${t.count} between 1 and 99`),
  ],
).enableRLS();
