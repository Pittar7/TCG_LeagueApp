// Terminy turniejów sezonu (PR F). Od nich zależą okresy boosterowe (5.3).
// Zmiana daty albo usunięcie turnieju przelicza okresy. Gdy w sezonie są już boostery
// dodane od tego dnia, admin musi to potwierdzić („Rozumiem”).

import { and, asc, count, eq, gte, inArray, ne, sql } from "drizzle-orm";

import {
  auditLog,
  boosterOpenings,
  leagues,
  seasonEntries,
  seasons,
  tournaments,
} from "@/db/schema";
import type { Db } from "@/server/card-import/repository";

export type TournamentErrorCode =
  "not-found" | "invalid-date" | "season-finished" | "confirm-needed";

export class TournamentError extends Error {
  constructor(
    readonly code: TournamentErrorCode,
    readonly affected = 0,
  ) {
    super(code);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** Dzień turnieju w strefie Europe/Warsaw (RRRR-MM-DD). */
const warsawDay = sql<string>`to_char(${tournaments.startsAt} at time zone 'Europe/Warsaw', 'YYYY-MM-DD')`;
const warsawTime = sql<string>`to_char(${tournaments.startsAt} at time zone 'Europe/Warsaw', 'HH24:MI')`;

export type TournamentRow = {
  id: string;
  seasonId: string;
  day: string;
  time: string;
  name: string | null;
  opensBoosterPeriod: boolean;
};

export async function listTournaments(db: Db, seasonIds: string[]): Promise<TournamentRow[]> {
  if (seasonIds.length === 0) return [];
  return db
    .select({
      id: tournaments.id,
      seasonId: tournaments.seasonId,
      day: warsawDay,
      time: warsawTime,
      name: tournaments.name,
      opensBoosterPeriod: tournaments.opensBoosterPeriod,
    })
    .from(tournaments)
    .where(inArray(tournaments.seasonId, seasonIds))
    .orderBy(asc(tournaments.startsAt));
}

/** Sklep i sezon turnieju (do sprawdzenia uprawnień). */
export async function tournamentScope(db: Db, id: string) {
  if (!UUID.test(id)) return null;
  const [row] = await db
    .select({ seasonId: tournaments.seasonId, shopId: leagues.shopId })
    .from(tournaments)
    .innerJoin(seasons, eq(seasons.id, tournaments.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(eq(tournaments.id, id));
  return row ?? null;
}

export async function seasonShop(db: Db, seasonId: string) {
  if (!UUID.test(seasonId)) return null;
  const [row] = await db
    .select({ shopId: leagues.shopId, status: seasons.status })
    .from(seasons)
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(eq(seasons.id, seasonId));
  return row ?? null;
}

function startsAtSql(day: string, time: string) {
  const parsed = new Date(`${day}T${time}:00Z`);
  if (
    !DATE.test(day) ||
    !TIME.test(time) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 16) !== `${day}T${time}`
  ) {
    throw new TournamentError("invalid-date");
  }
  return sql`(${`${day} ${time}`}::timestamp at time zone 'Europe/Warsaw')`;
}

/** Boostery sezonu (niewycofane) dodane od podanego dnia: tyle wpisów zmieni okres. */
async function boostersSince(db: Db, seasonId: string, day: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(boosterOpenings)
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
    .where(
      and(
        eq(seasonEntries.seasonId, seasonId),
        ne(boosterOpenings.status, "withdrawn"),
        gte(boosterOpenings.openedOn, sql`${day}::date`),
      ),
    );
  return row.n;
}

export type TournamentInput = {
  seasonId: string;
  day: string;
  time: string;
  name: string;
  opensBoosterPeriod: boolean;
  confirmed: boolean;
  actorId: string;
};

export async function createTournament(db: Db, input: TournamentInput): Promise<string> {
  const season = await seasonShop(db, input.seasonId);
  if (!season) throw new TournamentError("not-found");
  if (season.status === "finished") throw new TournamentError("season-finished");
  const startsAt = startsAtSql(input.day, input.time);
  const affected = await boostersSince(db, input.seasonId, input.day);
  if (affected > 0 && !input.confirmed) throw new TournamentError("confirm-needed", affected);
  const name = input.name.trim().slice(0, 80) || null;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(tournaments)
      .values({
        seasonId: input.seasonId,
        startsAt,
        name,
        opensBoosterPeriod: input.opensBoosterPeriod,
        createdBy: input.actorId,
      })
      .returning({ id: tournaments.id });
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "tournaments.create",
      targetType: "tournament",
      targetId: row.id,
      after: {
        seasonId: input.seasonId,
        day: input.day,
        time: input.time,
        name,
        opensBoosterPeriod: input.opensBoosterPeriod,
      },
    });
    return row.id;
  });
}

async function current(db: Db, id: string) {
  const [row] = (
    await listTournaments(db, [(await tournamentScope(db, id))?.seasonId ?? ""])
  ).filter((t) => t.id === id);
  return row ?? null;
}

export async function updateTournament(db: Db, input: TournamentInput & { id: string }) {
  const before = await current(db, input.id);
  if (!before) throw new TournamentError("not-found");
  const startsAt = startsAtSql(input.day, input.time);
  const changesPeriods =
    before.day !== input.day || before.opensBoosterPeriod !== input.opensBoosterPeriod;
  if (changesPeriods) {
    const from = before.day < input.day ? before.day : input.day;
    const affected = await boostersSince(db, before.seasonId, from);
    if (affected > 0 && !input.confirmed) throw new TournamentError("confirm-needed", affected);
  }
  const name = input.name.trim().slice(0, 80) || null;
  await db.transaction(async (tx) => {
    await tx
      .update(tournaments)
      .set({ startsAt, name, opensBoosterPeriod: input.opensBoosterPeriod, updatedAt: new Date() })
      .where(eq(tournaments.id, input.id));
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "tournaments.update",
      targetType: "tournament",
      targetId: input.id,
      before,
      after: {
        day: input.day,
        time: input.time,
        name,
        opensBoosterPeriod: input.opensBoosterPeriod,
      },
    });
  });
}

export async function deleteTournament(
  db: Db,
  input: { id: string; confirmed: boolean; actorId: string },
) {
  const before = await current(db, input.id);
  if (!before) throw new TournamentError("not-found");
  if (before.opensBoosterPeriod) {
    const affected = await boostersSince(db, before.seasonId, before.day);
    if (affected > 0 && !input.confirmed) throw new TournamentError("confirm-needed", affected);
  }
  await db.transaction(async (tx) => {
    await tx.delete(tournaments).where(eq(tournaments.id, input.id));
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: "tournaments.delete",
      targetType: "tournament",
      targetId: input.id,
      before,
    });
  });
}
