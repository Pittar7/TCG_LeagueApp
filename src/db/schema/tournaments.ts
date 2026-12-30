// Turnieje sezonu. Na razie tylko terminy (PR F): od nich zależą okresy boosterowe.
// Zapisy, talie i wyniki dojdą na tej samej tabeli (krok 6).

import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";
import { profiles } from "./people";
import { seasons } from "./seasons";

export const tournaments = pgTable(
  "tournaments",
  {
    id: id(),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => seasons.id, { onDelete: "restrict" }),
    // Data i godzina startu. Dzień okresu liczymy w strefie Europe/Warsaw.
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    name: text("name"),
    // „Przysługuje nowy booster”: turniej otwiera nowy okres boosterowy.
    opensBoosterPeriod: boolean("opens_booster_period").notNull().default(true),
    createdBy: uuid("created_by").references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tournaments_season_idx").on(t.seasonId, t.startsAt)],
).enableRLS();
