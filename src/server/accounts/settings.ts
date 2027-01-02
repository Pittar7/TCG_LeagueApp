// Konto: nick, ID z oficjalnych aplikacji, wygląd (specyfikacja 10.6, 12.8, 12.62).
// Gracz zmienia nick i dane z oficjalnej aplikacji raz na sezon; admin poprawia je bez limitu.
// Każda zmiana trafia do logu zmian.

import { and, asc, eq, inArray, or } from "drizzle-orm";

import {
  auditLog,
  games,
  leagues,
  playerGameIds,
  profiles,
  seasonEntries,
  seasons,
} from "@/db/schema";
import { cleanAppearance, type Appearance } from "@/lib/appearance";
import type { Db } from "@/server/card-import/repository";
import { normalizeOfficialId } from "@/server/entries/rules";
import { cleanNickname } from "@/server/players/rules";
import { blockingEntries, type OngoingEntry } from "./rules";

export type SettingsErrorCode =
  | "not-found"
  | "nickname-length"
  | "nickname-taken"
  | "nickname-same"
  | "nickname-locked"
  | "official-id-required"
  | "official-id-taken"
  | "game-ids-locked"
  | "reason-required";

export class SettingsError extends Error {
  constructor(readonly code: SettingsErrorCode) {
    super(code);
  }
}

// Transakcja Drizzle ma te same metody co baza.
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type DbOrTx = Db | Tx;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uniqueConstraint(error: unknown): string | null {
  const e = error as { code?: string; constraint_name?: string; cause?: unknown };
  const inner = (e.cause ?? e) as { code?: string; constraint_name?: string };
  return inner.code === "23505" ? (inner.constraint_name ?? "") : null;
}

/** Zgłoszenia gracza w sezonach, które trwają albo mają otwarte zapisy (opcjonalnie jednej gry). */
export async function ongoingEntries(
  db: DbOrTx,
  profileId: string,
  gameId?: string,
): Promise<OngoingEntry[]> {
  const rows = await db
    .select({
      seasonName: seasons.name,
      leagueName: leagues.name,
      enteredAt: seasonEntries.createdAt,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        inArray(seasonEntries.status, ["pending", "approved"]),
        inArray(seasons.status, ["registration", "active"]),
        gameId ? eq(leagues.gameId, gameId) : undefined,
      ),
    )
    .orderBy(asc(seasonEntries.createdAt));
  return rows;
}

/**
 * Zgłoszenia, które czekają na organizatora (12.69): niezatwierdzone albo zatwierdzony kandydat
 * bez talii startowej. Widz (świadomie nie gra) się tu nie liczy.
 */
export async function waitingEntries(db: Db, profileId: string): Promise<OngoingEntry[]> {
  return db
    .select({
      seasonName: seasons.name,
      leagueName: leagues.name,
      enteredAt: seasonEntries.createdAt,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        inArray(seasons.status, ["registration", "active"]),
        or(
          eq(seasonEntries.status, "pending"),
          and(eq(seasonEntries.status, "approved"), eq(seasonEntries.level, "candidate")),
        ),
      ),
    )
    .orderBy(asc(seasonEntries.createdAt));
}

export type GameIdsView = {
  gameId: string;
  gameName: string;
  officialId: string | null;
  officialNick: string | null;
  /** Sezony, które blokują kolejną zmianę (pusta lista = można zmienić). */
  lockedBy: OngoingEntry[];
};

export type AccountOverview = {
  nickname: string;
  nicknameChangeRequired: boolean;
  nicknameLockedBy: OngoingEntry[];
  games: GameIdsView[];
  appearance: Appearance;
};

export async function accountOverview(db: Db, profileId: string): Promise<AccountOverview> {
  const [profile] = await db
    .select({
      nickname: profiles.nickname,
      nicknameChangeRequired: profiles.nicknameChangeRequired,
      nicknameChangedAt: profiles.nicknameChangedAt,
      appearance: profiles.appearance,
    })
    .from(profiles)
    .where(eq(profiles.id, profileId));
  if (!profile) throw new SettingsError("not-found");

  const allGames = await db
    .select({ id: games.id, name: games.name })
    .from(games)
    .orderBy(asc(games.name));
  const ids = await db
    .select({
      gameId: playerGameIds.gameId,
      officialId: playerGameIds.officialId,
      officialNick: playerGameIds.officialNick,
      changedAt: playerGameIds.changedAt,
    })
    .from(playerGameIds)
    .where(eq(playerGameIds.profileId, profileId));

  const gameViews: GameIdsView[] = [];
  for (const game of allGames) {
    const row = ids.find((r) => r.gameId === game.id);
    gameViews.push({
      gameId: game.id,
      gameName: game.name,
      officialId: row?.officialId ?? null,
      officialNick: row?.officialNick ?? null,
      lockedBy: row
        ? blockingEntries(row.changedAt, await ongoingEntries(db, profileId, game.id))
        : [],
    });
  }

  return {
    nickname: profile.nickname,
    nicknameChangeRequired: profile.nicknameChangeRequired,
    // Wymuszona zmiana nie podlega limitowi
    nicknameLockedBy: profile.nicknameChangeRequired
      ? []
      : blockingEntries(profile.nicknameChangedAt, await ongoingEntries(db, profileId)),
    games: gameViews,
    appearance: cleanAppearance(profile.appearance),
  };
}

/** Zmiana nicku przez gracza: raz na sezon, a zmiana wymuszona przez admina bez limitu. */
export async function changeOwnNickname(db: Db, profileId: string, value: string) {
  const nickname = cleanNickname(value);
  if (!nickname) throw new SettingsError("nickname-length");
  try {
    await db.transaction(async (tx) => {
      // Blokada wiersza: dwie zmiany wysłane naraz nie przejdą obie
      const [before] = await tx
        .select({
          nickname: profiles.nickname,
          required: profiles.nicknameChangeRequired,
          changedAt: profiles.nicknameChangedAt,
        })
        .from(profiles)
        .where(eq(profiles.id, profileId))
        .for("update");
      if (!before) throw new SettingsError("not-found");
      if (before.nickname === nickname) throw new SettingsError("nickname-same");
      if (!before.required) {
        const blocking = blockingEntries(before.changedAt, await ongoingEntries(tx, profileId));
        if (blocking.length > 0) throw new SettingsError("nickname-locked");
      }
      await tx
        .update(profiles)
        .set(
          before.required
            ? { nickname, nicknameChangeRequired: false }
            : { nickname, nicknameChangedAt: new Date() },
        )
        .where(eq(profiles.id, profileId));
      await tx.insert(auditLog).values({
        actorId: profileId,
        action: before.required ? "accounts.nickname-forced" : "accounts.nickname",
        targetType: "profile",
        targetId: profileId,
        before: { nickname: before.nickname },
        after: { nickname },
      });
    });
  } catch (error) {
    if (uniqueConstraint(error)?.includes("profiles_nickname")) {
      throw new SettingsError("nickname-taken");
    }
    throw error;
  }
}

/**
 * ID i nick z oficjalnej aplikacji wpisywane przez gracza (Konto → Moje gry albo zgłoszenie
 * do sezonu). Pierwsze wpisanie bez limitu, każda zmiana raz na sezon tej gry.
 * Działa w podanej transakcji; zajęte ID kończy się błędem bazy, który tłumaczy wywołujący.
 */
export async function writeOwnGameIds(
  tx: DbOrTx,
  input: { profileId: string; gameId: string; officialId: string; officialNick: string | null },
): Promise<"unchanged" | "created" | "changed"> {
  const [before] = await tx
    .select({
      officialId: playerGameIds.officialId,
      officialNick: playerGameIds.officialNick,
      changedAt: playerGameIds.changedAt,
    })
    .from(playerGameIds)
    .where(
      and(eq(playerGameIds.profileId, input.profileId), eq(playerGameIds.gameId, input.gameId)),
    )
    .for("update");
  if (!before) {
    await tx.insert(playerGameIds).values({
      profileId: input.profileId,
      gameId: input.gameId,
      officialId: input.officialId,
      officialNick: input.officialNick,
    });
  } else {
    if (before.officialId === input.officialId && before.officialNick === input.officialNick) {
      return "unchanged";
    }
    const blocking = blockingEntries(
      before.changedAt,
      await ongoingEntries(tx, input.profileId, input.gameId),
    );
    if (blocking.length > 0) throw new SettingsError("game-ids-locked");
    await tx
      .update(playerGameIds)
      .set({
        officialId: input.officialId,
        officialNick: input.officialNick,
        changedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(eq(playerGameIds.profileId, input.profileId), eq(playerGameIds.gameId, input.gameId)),
      );
  }
  await tx.insert(auditLog).values({
    actorId: input.profileId,
    action: "accounts.official-ids",
    targetType: "profile",
    targetId: input.profileId,
    before: before ? { officialId: before.officialId, officialNick: before.officialNick } : null,
    after: { gameId: input.gameId, officialId: input.officialId, officialNick: input.officialNick },
  });
  return before ? "changed" : "created";
}

/** Konto → Moje gry. */
export async function changeOwnGameIds(
  db: Db,
  input: { profileId: string; gameId: string; officialId: string; officialNick: string },
) {
  if (!UUID.test(input.gameId)) throw new SettingsError("not-found");
  const officialId = normalizeOfficialId(input.officialId);
  if (!officialId) throw new SettingsError("official-id-required");
  const officialNick = input.officialNick.trim().slice(0, 40) || null;
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.id, input.gameId));
  if (!game) throw new SettingsError("not-found");
  try {
    await db.transaction((tx) =>
      writeOwnGameIds(tx, {
        profileId: input.profileId,
        gameId: game.id,
        officialId,
        officialNick,
      }),
    );
  } catch (error) {
    if (uniqueConstraint(error)?.includes("player_game_ids_official")) {
      throw new SettingsError("official-id-taken");
    }
    throw error;
  }
}

export async function saveAppearance(db: Db, profileId: string, raw: unknown) {
  const appearance = cleanAppearance(raw);
  await db.update(profiles).set({ appearance }).where(eq(profiles.id, profileId));
  return appearance;
}

/** Wygląd zapisany przy koncie albo null, gdy jeszcze nic nie zapisano. */
export async function storedAppearance(db: Db, profileId: string): Promise<Appearance | null> {
  const [row] = await db
    .select({ appearance: profiles.appearance })
    .from(profiles)
    .where(eq(profiles.id, profileId));
  return row?.appearance ? cleanAppearance(row.appearance) : null;
}

// --- Panel → Gracze: poprawki admina (gracze z kontem) ---

/** Sklepy i gry, w których gracz ma zgłoszenie (czekające albo zatwierdzone). */
export async function playerShopGames(
  db: Db,
  profileId: string,
): Promise<{ shopId: string; gameId: string }[]> {
  if (!UUID.test(profileId)) return [];
  return db
    .selectDistinct({ shopId: leagues.shopId, gameId: leagues.gameId })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(
      and(
        eq(seasonEntries.profileId, profileId),
        inArray(seasonEntries.status, ["pending", "approved"]),
      ),
    );
}

const cleanReason = (value: string) => {
  const reason = value.trim();
  if (reason.length < 3) throw new SettingsError("reason-required");
  return reason.slice(0, 500);
};

/** Admin poprawia ID i nick z oficjalnej aplikacji graczowi z kontem. Nie zużywa limitu gracza. */
export async function adminSetGameIds(
  db: Db,
  input: {
    profileId: string;
    gameId: string;
    officialId: string;
    officialNick: string;
    reason: string;
    actorId: string;
  },
) {
  const officialId = normalizeOfficialId(input.officialId);
  if (!officialId) throw new SettingsError("official-id-required");
  const officialNick = input.officialNick.trim().slice(0, 40) || null;
  const reason = cleanReason(input.reason);
  try {
    await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ officialId: playerGameIds.officialId, officialNick: playerGameIds.officialNick })
        .from(playerGameIds)
        .where(
          and(eq(playerGameIds.profileId, input.profileId), eq(playerGameIds.gameId, input.gameId)),
        );
      await tx
        .insert(playerGameIds)
        .values({ profileId: input.profileId, gameId: input.gameId, officialId, officialNick })
        .onConflictDoUpdate({
          target: [playerGameIds.profileId, playerGameIds.gameId],
          set: { officialId, officialNick, updatedAt: new Date() },
        });
      await tx.insert(auditLog).values({
        actorId: input.actorId,
        action: "players.official-ids",
        targetType: "profile",
        targetId: input.profileId,
        before: before ?? null,
        after: { gameId: input.gameId, officialId, officialNick, reason },
      });
    });
  } catch (error) {
    if (uniqueConstraint(error)?.includes("player_game_ids_official")) {
      throw new SettingsError("official-id-taken");
    }
    throw error;
  }
}

/** Admin wymusza zmianę nicku (albo ją odwołuje). Nicku sam nie edytuje (10.6). */
export async function adminRequireNicknameChange(
  db: Db,
  input: { profileId: string; required: boolean; reason: string; actorId: string },
) {
  const reason = cleanReason(input.reason);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(profiles)
      .set({ nicknameChangeRequired: input.required })
      .where(eq(profiles.id, input.profileId))
      .returning({ nickname: profiles.nickname });
    if (!row) throw new SettingsError("not-found");
    await tx.insert(auditLog).values({
      actorId: input.actorId,
      action: input.required ? "players.nickname-require" : "players.nickname-require-cancel",
      targetType: "profile",
      targetId: input.profileId,
      after: { nickname: row.nickname, reason },
    });
  });
}

/** Czy nick jest wymagany do zmiany (pasek na każdej stronie). */
export async function nicknameChangeRequired(db: Db, profileId: string): Promise<boolean> {
  const [row] = await db
    .select({ required: profiles.nicknameChangeRequired })
    .from(profiles)
    .where(eq(profiles.id, profileId));
  return row?.required ?? false;
}
