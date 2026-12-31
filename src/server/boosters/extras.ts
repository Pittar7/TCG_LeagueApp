// Poprawki potwierdzonych boosterów i dodatkowe boostery (specyfikacja 11.1, 5.3, 12.59).
// - Poprawka: gracz zgłasza pomyłkę (zatwierdza admin: boosters.approve) albo admin poprawia
//   od razu (boosters.enter). Kolekcja zmienia się o różnicę (collection_grants „correction”).
// - Dodatkowe boostery: prośba gracza z decyzją admina albo przyznanie ręczne (boosters.grant).
// Uprawnienia w sklepie sprawdzają akcje serwera. Nikt nie decyduje we własnej sprawie.

import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  auditLog,
  boosterCards,
  boosterCorrectionCards,
  boosterCorrections,
  boosterGrants,
  boosterOpenings,
  boosterRequests,
  cardSets,
  cards,
  collectionGrants,
  leagues,
  profiles,
  seasonEntries,
  seasons,
} from "@/db/schema";
import { notSamePerson, ownershipConflict } from "@/server/accounts/links";
import type { Db } from "@/server/card-import/repository";
import { getGame } from "@/games/registry";
import {
  MAX_GRANT_QTY,
  MAX_REQUEST_QTY,
  checkCount,
  diffLines,
  mergeCards,
  totalCards,
  type BoosterCardLine,
} from "./rules";
import { BoosterError, checkCards, getBooster, type BoosterDetail, type Tx } from "./service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanText(value: string, min = 3) {
  const text = value.trim().slice(0, 500);
  if (text.length < min) throw new BoosterError("note-required");
  return text;
}

// ── Poprawki ─────────────────────────────────────────────────────────────────

/** Właściciel nie decyduje we własnej sprawie, także z konta powiązanego (12.63). */
async function notOwner(db: Db, ownerId: string, actorId: string) {
  const conflict = await ownershipConflict(db, actorId, ownerId);
  if (conflict) throw new BoosterError(conflict === "own" ? "own-booster" : "linked-account");
}

export type CorrectionView = {
  id: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  byAdmin: boolean;
  reason: string;
  requestedBy: string;
  requestedByNickname: string;
  createdAt: Date;
  decisionNote: string | null;
  decidedByNickname: string | null;
  changes: { cardId: string; name: string; before: number; after: number; delta: number }[];
  newCards: { cardId: string; name: string; count: number }[];
};

async function validateNewList(db: Db, booster: BoosterDetail, cardsIn: BoosterCardLine[]) {
  const lines = mergeCards(cardsIn);
  if (lines.length === 0) throw new BoosterError("no-cards");
  const size = getGame(booster.gameSlug)?.boosterSize ?? { min: 1, max: 99 };
  if (checkCount(totalCards(lines), booster.packCount, size) === "too-many") {
    throw new BoosterError("too-many-cards");
  }
  await checkCards(db, booster.setId, lines);
  const changes = diffLines(
    booster.cards.map((c) => ({ cardId: c.cardId, count: c.count })),
    lines,
  );
  if (changes.length === 0) throw new BoosterError("no-changes");
  return { lines, changes };
}

/** Wprowadza nową listę: kolekcja o różnicę, nowa lista w boosterze. */
async function applyCorrection(
  tx: Tx,
  booster: BoosterDetail,
  correctionId: string,
  lines: BoosterCardLine[],
  actorId: string,
) {
  const changes = diffLines(
    booster.cards.map((c) => ({ cardId: c.cardId, count: c.count })),
    lines,
  );
  if (changes.length > 0) {
    await tx.insert(collectionGrants).values(
      changes.map((c) => ({
        entryId: booster.entryId,
        cardId: c.cardId,
        count: c.delta,
        source: "correction" as const,
        sourceId: correctionId,
        createdBy: actorId,
      })),
    );
  }
  await tx.delete(boosterCards).where(eq(boosterCards.openingId, booster.id));
  await tx.insert(boosterCards).values(lines.map((l) => ({ openingId: booster.id, ...l })));
  await tx
    .update(boosterOpenings)
    .set({ updatedAt: new Date() })
    .where(eq(boosterOpenings.id, booster.id));
}

async function insertCorrection(
  tx: Tx,
  params: {
    booster: BoosterDetail;
    lines: BoosterCardLine[];
    reason: string;
    actorId: string;
    byAdmin: boolean;
  },
) {
  const now = new Date();
  const [row] = await tx
    .insert(boosterCorrections)
    .values({
      openingId: params.booster.id,
      requestedBy: params.actorId,
      byAdmin: params.byAdmin,
      reason: params.reason,
      oldCards: params.booster.cards.map((c) => ({ cardId: c.cardId, count: c.count })),
      ...(params.byAdmin
        ? { status: "approved" as const, decidedBy: params.actorId, decidedAt: now }
        : {}),
    })
    .returning({ id: boosterCorrections.id });
  await tx
    .insert(boosterCorrectionCards)
    .values(params.lines.map((l) => ({ correctionId: row.id, ...l })));
  return row.id;
}

function isPendingConflict(error: unknown) {
  const e = error as {
    code?: string;
    cause?: { code?: string; constraint_name?: string };
    constraint_name?: string;
  };
  const inner = e.cause ?? e;
  return inner.code === "23505" && (inner.constraint_name ?? "").includes("one_pending");
}

/** Gracz zgłasza pomyłkę w potwierdzonym boosterze: nowa lista i opis problemu. */
export async function reportMistake(
  db: Db,
  params: { openingId: string; cards: BoosterCardLine[]; reason: string; actorId: string },
) {
  const booster = await getBooster(db, params.openingId);
  if (!booster || booster.ownerId !== params.actorId) throw new BoosterError("not-found");
  if (booster.status !== "approved") throw new BoosterError("wrong-state");
  const reason = cleanText(params.reason);
  const { lines, changes } = await validateNewList(db, booster, params.cards);
  try {
    await db.transaction(async (tx) => {
      const id = await insertCorrection(tx, {
        booster,
        lines,
        reason,
        actorId: params.actorId,
        byAdmin: false,
      });
      await tx.insert(auditLog).values({
        actorId: params.actorId,
        action: "boosters.mistake",
        targetType: "booster_opening",
        targetId: booster.id,
        after: { correctionId: id, note: reason, changes },
      });
    });
  } catch (error) {
    if (isPendingConflict(error)) throw new BoosterError("pending-correction");
    throw error;
  }
}

/** Admin poprawia listę od razu (bez zgłoszenia gracza), z powodem widocznym dla gracza. */
export async function adminCorrect(
  db: Db,
  params: { openingId: string; cards: BoosterCardLine[]; reason: string; actorId: string },
) {
  const booster = await getBooster(db, params.openingId);
  if (!booster) throw new BoosterError("not-found");
  await notOwner(db, booster.ownerId, params.actorId);
  if (booster.status !== "approved") throw new BoosterError("wrong-state");
  if (await pendingCorrection(db, booster.id)) throw new BoosterError("pending-correction");
  const reason = cleanText(params.reason);
  const { lines, changes } = await validateNewList(db, booster, params.cards);
  try {
    await db.transaction(async (tx) => {
      const id = await insertCorrection(tx, {
        booster,
        lines,
        reason,
        actorId: params.actorId,
        byAdmin: true,
      });
      await applyCorrection(tx, booster, id, lines, params.actorId);
      await tx.insert(auditLog).values({
        actorId: params.actorId,
        action: "boosters.admin-correct",
        targetType: "booster_opening",
        targetId: booster.id,
        after: { correctionId: id, note: reason, changes },
      });
    });
  } catch (error) {
    if (isPendingConflict(error)) throw new BoosterError("pending-correction");
    throw error;
  }
}

async function correctionWithBooster(db: Db, correctionId: string) {
  if (!UUID.test(correctionId)) return null;
  const [row] = await db
    .select({ openingId: boosterCorrections.openingId, status: boosterCorrections.status })
    .from(boosterCorrections)
    .where(eq(boosterCorrections.id, correctionId));
  if (!row) return null;
  const booster = await getBooster(db, row.openingId);
  return booster ? { ...row, booster } : null;
}

/** Sklep boostera, którego dotyczy poprawka (do sprawdzenia uprawnień). */
export async function correctionShop(db: Db, correctionId: string) {
  return (await correctionWithBooster(db, correctionId))?.booster.shopId ?? null;
}

/** Admin zatwierdza zgłoszoną pomyłkę: kolekcja zmienia się o różnicę. */
export async function approveCorrection(db: Db, params: { correctionId: string; actorId: string }) {
  const found = await correctionWithBooster(db, params.correctionId);
  if (!found) throw new BoosterError("not-found");
  await notOwner(db, found.booster.ownerId, params.actorId);
  const lines = await db
    .select({ cardId: boosterCorrectionCards.cardId, count: boosterCorrectionCards.count })
    .from(boosterCorrectionCards)
    .where(eq(boosterCorrectionCards.correctionId, params.correctionId));
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(boosterCorrections)
      .set({ status: "approved", decidedBy: params.actorId, decidedAt: new Date() })
      .where(
        and(
          eq(boosterCorrections.id, params.correctionId),
          eq(boosterCorrections.status, "pending"),
        ),
      )
      .returning({ id: boosterCorrections.id });
    if (!row) throw new BoosterError("wrong-state");
    await applyCorrection(tx, found.booster, params.correctionId, lines, params.actorId);
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.mistake-approve",
      targetType: "booster_opening",
      targetId: found.booster.id,
      after: { correctionId: params.correctionId },
    });
  });
}

/** Admin odrzuca zgłoszenie z komentarzem, a gracz wycofuje swoje. Lista się nie zmienia. */
export async function closeCorrection(
  db: Db,
  params: { correctionId: string; actorId: string; note: string; as: "reject" | "withdraw" },
) {
  const found = await correctionWithBooster(db, params.correctionId);
  if (!found) throw new BoosterError("not-found");
  const own = found.booster.ownerId === params.actorId;
  if (params.as === "reject") await notOwner(db, found.booster.ownerId, params.actorId);
  if (params.as === "withdraw" && !own) throw new BoosterError("not-found");
  const note = params.as === "reject" ? cleanText(params.note) : null;
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(boosterCorrections)
      .set({
        status: params.as === "reject" ? "rejected" : "withdrawn",
        decidedBy: params.actorId,
        decidedAt: new Date(),
        decisionNote: note,
      })
      .where(
        and(
          eq(boosterCorrections.id, params.correctionId),
          eq(boosterCorrections.status, "pending"),
        ),
      )
      .returning({ id: boosterCorrections.id });
    if (!row) throw new BoosterError("wrong-state");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: params.as === "reject" ? "boosters.mistake-reject" : "boosters.mistake-withdraw",
      targetType: "booster_opening",
      targetId: found.booster.id,
      after: { correctionId: params.correctionId, note },
    });
  });
}

/** Poprawki boostera (od najnowszej) z listą zmian. */
export async function boosterCorrectionsOf(
  db: Db,
  booster: BoosterDetail,
): Promise<CorrectionView[]> {
  const rows = await db
    .select({
      id: boosterCorrections.id,
      status: boosterCorrections.status,
      byAdmin: boosterCorrections.byAdmin,
      reason: boosterCorrections.reason,
      requestedBy: boosterCorrections.requestedBy,
      requestedByNickname: profiles.nickname,
      createdAt: boosterCorrections.createdAt,
      decisionNote: boosterCorrections.decisionNote,
      decidedBy: boosterCorrections.decidedBy,
      oldCards: boosterCorrections.oldCards,
    })
    .from(boosterCorrections)
    .innerJoin(profiles, eq(profiles.id, boosterCorrections.requestedBy))
    .where(eq(boosterCorrections.openingId, booster.id))
    .orderBy(desc(boosterCorrections.createdAt));
  if (rows.length === 0) return [];
  const newCards = await db
    .select({
      correctionId: boosterCorrectionCards.correctionId,
      cardId: boosterCorrectionCards.cardId,
      name: cards.name,
      count: boosterCorrectionCards.count,
    })
    .from(boosterCorrectionCards)
    .innerJoin(cards, eq(cards.id, boosterCorrectionCards.cardId))
    .where(
      inArray(
        boosterCorrectionCards.correctionId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(cards.name));
  const deciderIds = rows.map((r) => r.decidedBy).filter((v): v is string => Boolean(v));
  const deciders =
    deciderIds.length === 0
      ? []
      : await db
          .select({ id: profiles.id, nickname: profiles.nickname })
          .from(profiles)
          .where(inArray(profiles.id, deciderIds));
  const names = new Map(newCards.map((c) => [c.cardId, c.name]));
  for (const c of booster.cards) names.set(c.cardId, c.name);
  const oldIds = rows
    .flatMap((r) => (r.oldCards as BoosterCardLine[]).map((l) => l.cardId))
    .filter((id) => !names.has(id));
  if (oldIds.length > 0) {
    const extra = await db
      .select({ id: cards.id, name: cards.name })
      .from(cards)
      .where(inArray(cards.id, oldIds));
    for (const c of extra) names.set(c.id, c.name);
  }
  return rows.map((r) => {
    const list = newCards.filter((c) => c.correctionId === r.id);
    return {
      id: r.id,
      status: r.status,
      byAdmin: r.byAdmin,
      reason: r.reason,
      requestedBy: r.requestedBy,
      requestedByNickname: r.requestedByNickname,
      createdAt: r.createdAt,
      decisionNote: r.decisionNote,
      decidedByNickname: deciders.find((d) => d.id === r.decidedBy)?.nickname ?? null,
      changes: diffLines(r.oldCards as BoosterCardLine[], list)
        .map((c) => ({ ...c, name: names.get(c.cardId) ?? "?" }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      newCards: list.map(({ cardId, name, count: n }) => ({ cardId, name, count: n })),
    };
  });
}

export async function pendingCorrection(db: Db, openingId: string) {
  const [row] = await db
    .select({ id: boosterCorrections.id })
    .from(boosterCorrections)
    .where(
      and(eq(boosterCorrections.openingId, openingId), eq(boosterCorrections.status, "pending")),
    );
  return row ?? null;
}

export type CorrectionListItem = {
  id: string;
  openingId: string;
  ownerNickname: string;
  setCode: string;
  leagueName: string;
  seasonName: string;
  createdAt: Date;
};

/** Zgłoszone pomyłki do decyzji w sklepach admina (bez jego własnych boosterów). */
export async function correctionsToDecide(
  db: Db,
  profileId: string,
  shops: "all" | string[],
): Promise<CorrectionListItem[]> {
  if (shops !== "all" && shops.length === 0) return [];
  return db
    .select({
      id: boosterCorrections.id,
      openingId: boosterOpenings.id,
      ownerNickname: profiles.nickname,
      setCode: cardSets.code,
      leagueName: leagues.name,
      seasonName: seasons.name,
      createdAt: boosterCorrections.createdAt,
    })
    .from(boosterCorrections)
    .innerJoin(boosterOpenings, eq(boosterOpenings.id, boosterCorrections.openingId))
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .innerJoin(cardSets, eq(cardSets.id, boosterOpenings.setId))
    .where(
      and(
        eq(boosterCorrections.status, "pending"),
        notSamePerson(seasonEntries.profileId, profileId),
        shops === "all" ? undefined : inArray(leagues.shopId, shops),
      ),
    )
    .orderBy(asc(boosterCorrections.createdAt));
}

// ── Dodatkowe boostery ───────────────────────────────────────────────────────

/** Zgłoszenie gracza w sezonie z danymi do uprawnień: sklep, właściciel. */
export async function entryScope(db: Db, entryId: string) {
  if (!UUID.test(entryId)) return null;
  const [row] = await db
    .select({
      entryId: seasonEntries.id,
      profileId: seasonEntries.profileId,
      shopId: leagues.shopId,
      level: seasonEntries.level,
      status: seasonEntries.status,
      seasonStatus: seasons.status,
    })
    .from(seasonEntries)
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
    .where(eq(seasonEntries.id, entryId));
  return row ?? null;
}

function activePlayer(scope: NonNullable<Awaited<ReturnType<typeof entryScope>>>) {
  return (
    scope.status === "approved" &&
    scope.level === "player" &&
    (scope.seasonStatus === "registration" || scope.seasonStatus === "active")
  );
}

function checkQty(qty: number, max: number) {
  if (!Number.isInteger(qty) || qty < 1 || qty > max) throw new BoosterError("invalid-qty");
}

export async function createRequest(
  db: Db,
  params: { entryId: string; qty: number; reason: string; actorId: string },
) {
  const scope = await entryScope(db, params.entryId);
  if (!scope || scope.profileId !== params.actorId || !activePlayer(scope)) {
    throw new BoosterError("no-season");
  }
  checkQty(params.qty, MAX_REQUEST_QTY);
  const reason = cleanText(params.reason);
  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(boosterRequests)
        .values({ entryId: params.entryId, qty: params.qty, reason })
        .returning({ id: boosterRequests.id });
      await tx.insert(auditLog).values({
        actorId: params.actorId,
        action: "boosters.request",
        targetType: "booster_request",
        targetId: row.id,
        after: { qty: params.qty, reason },
      });
    });
  } catch (error) {
    if (isPendingConflict(error)) throw new BoosterError("pending-request");
    throw error;
  }
}

export async function requestScope(db: Db, requestId: string) {
  if (!UUID.test(requestId)) return null;
  const [row] = await db
    .select({ entryId: boosterRequests.entryId })
    .from(boosterRequests)
    .where(eq(boosterRequests.id, requestId));
  return row ? entryScope(db, row.entryId) : null;
}

/** Decyzja o prośbie: zgoda (admin może zmienić liczbę) albo odmowa z komentarzem; gracz może wycofać. */
export async function decideRequest(
  db: Db,
  params: {
    requestId: string;
    actorId: string;
    as: "approve" | "reject" | "withdraw";
    qty?: number;
    note?: string;
  },
) {
  const scope = await requestScope(db, params.requestId);
  if (!scope) throw new BoosterError("not-found");
  const own = scope.profileId === params.actorId;
  if (params.as === "withdraw") {
    if (!own) throw new BoosterError("not-found");
  } else {
    await notOwner(db, scope.profileId, params.actorId);
  }
  if (params.as === "approve") checkQty(params.qty ?? 0, MAX_REQUEST_QTY);
  const note =
    params.as === "reject"
      ? cleanText(params.note ?? "")
      : (params.note ?? "").trim().slice(0, 500) || null;
  await db.transaction(async (tx) => {
    const status =
      params.as === "approve" ? "approved" : params.as === "reject" ? "rejected" : "withdrawn";
    const [row] = await tx
      .update(boosterRequests)
      .set({
        status,
        grantedQty: params.as === "approve" ? params.qty : null,
        decidedBy: params.actorId,
        decidedAt: new Date(),
        decisionNote: note,
      })
      .where(and(eq(boosterRequests.id, params.requestId), eq(boosterRequests.status, "pending")))
      .returning({ id: boosterRequests.id, reason: boosterRequests.reason });
    if (!row) throw new BoosterError("wrong-state");
    if (params.as === "approve") {
      await tx.insert(boosterGrants).values({
        entryId: scope.entryId,
        qty: params.qty!,
        source: "request",
        note: row.reason,
        requestId: params.requestId,
        grantedBy: params.actorId,
      });
    }
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: `boosters.request-${params.as}`,
      targetType: "booster_request",
      targetId: params.requestId,
      after: { qty: params.qty ?? null, note },
    });
  });
}

/** Admin przyznaje dodatkowe boostery ręcznie, z powodem widocznym dla gracza. */
export async function grantBoosters(
  db: Db,
  params: { entryId: string; qty: number; note: string; actorId: string },
) {
  const scope = await entryScope(db, params.entryId);
  if (!scope || !activePlayer(scope)) throw new BoosterError("no-season");
  await notOwner(db, scope.profileId, params.actorId);
  checkQty(params.qty, MAX_GRANT_QTY);
  const note = cleanText(params.note);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(boosterGrants)
      .values({
        entryId: params.entryId,
        qty: params.qty,
        source: "manual",
        note,
        grantedBy: params.actorId,
      })
      .returning({ id: boosterGrants.id });
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.grant",
      targetType: "booster_grant",
      targetId: row.id,
      after: { entryId: params.entryId, qty: params.qty, note },
    });
  });
}

export async function grantScope(db: Db, grantId: string) {
  if (!UUID.test(grantId)) return null;
  const [row] = await db
    .select({ entryId: boosterGrants.entryId })
    .from(boosterGrants)
    .where(eq(boosterGrants.id, grantId));
  return row ? entryScope(db, row.entryId) : null;
}

/** Cofnięcie dodatkowych boosterów (z powodem). Wpis zostaje w historii. */
export async function revokeGrant(
  db: Db,
  params: { grantId: string; note: string; actorId: string },
) {
  const scope = await grantScope(db, params.grantId);
  if (!scope) throw new BoosterError("not-found");
  await notOwner(db, scope.profileId, params.actorId);
  const note = cleanText(params.note);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(boosterGrants)
      .set({ revokedAt: new Date(), revokedBy: params.actorId, revokeNote: note })
      .where(and(eq(boosterGrants.id, params.grantId), isNull(boosterGrants.revokedAt)))
      .returning({ id: boosterGrants.id });
    if (!row) throw new BoosterError("wrong-state");
    await tx.insert(auditLog).values({
      actorId: params.actorId,
      action: "boosters.grant-revoke",
      targetType: "booster_grant",
      targetId: params.grantId,
      after: { note },
    });
  });
}

export type GrantView = {
  id: string;
  entryId: string;
  qty: number;
  source: "request" | "manual" | "over_limit";
  note: string;
  createdAt: Date;
};

/** Aktywne dodatkowe boostery zgłoszeń (do rozbicia licznika i Panelu → Gracze). */
export async function activeGrants(db: Db, entryIds: string[]): Promise<GrantView[]> {
  if (entryIds.length === 0) return [];
  return db
    .select({
      id: boosterGrants.id,
      entryId: boosterGrants.entryId,
      qty: boosterGrants.qty,
      source: boosterGrants.source,
      note: boosterGrants.note,
      createdAt: boosterGrants.createdAt,
    })
    .from(boosterGrants)
    .where(and(inArray(boosterGrants.entryId, entryIds), isNull(boosterGrants.revokedAt)))
    .orderBy(asc(boosterGrants.createdAt));
}

export type RequestView = {
  id: string;
  entryId: string;
  qty: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  grantedQty: number | null;
  decisionNote: string | null;
  createdAt: Date;
  ownerNickname: string;
  leagueName: string;
  seasonName: string;
};

function requestQuery(db: Db) {
  return db
    .select({
      id: boosterRequests.id,
      entryId: boosterRequests.entryId,
      qty: boosterRequests.qty,
      reason: boosterRequests.reason,
      status: boosterRequests.status,
      grantedQty: boosterRequests.grantedQty,
      decisionNote: boosterRequests.decisionNote,
      createdAt: boosterRequests.createdAt,
      ownerNickname: profiles.nickname,
      leagueName: leagues.name,
      seasonName: seasons.name,
    })
    .from(boosterRequests)
    .innerJoin(seasonEntries, eq(seasonEntries.id, boosterRequests.entryId))
    .innerJoin(profiles, eq(profiles.id, seasonEntries.profileId))
    .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
    .innerJoin(leagues, eq(leagues.id, seasons.leagueId));
}

/** Ostatnia prośba gracza w każdym z jego zgłoszeń (do pokazania przy liczniku). */
export async function latestRequests(db: Db, entryIds: string[]): Promise<RequestView[]> {
  if (entryIds.length === 0) return [];
  const rows = await requestQuery(db)
    .where(inArray(boosterRequests.entryId, entryIds))
    .orderBy(desc(boosterRequests.createdAt));
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.entryId) ? false : (seen.add(r.entryId), true)));
}

/** Prośby czekające na decyzję w sklepach admina (bez jego własnych). */
export async function requestsToDecide(db: Db, profileId: string, shops: "all" | string[]) {
  if (shops !== "all" && shops.length === 0) return [];
  return requestQuery(db)
    .where(
      and(
        eq(boosterRequests.status, "pending"),
        notSamePerson(seasonEntries.profileId, profileId),
        shops === "all" ? undefined : inArray(leagues.shopId, shops),
      ),
    )
    .orderBy(asc(boosterRequests.createdAt));
}

/** Liczba spraw dodatkowych: pomyłki (boosters.approve) i prośby (boosters.grant). */
export async function extrasCount(
  db: Db,
  profileId: string,
  approveShops: "all" | string[],
  grantShops: "all" | string[],
) {
  const scoped = (shops: "all" | string[]) =>
    shops === "all"
      ? undefined
      : inArray(
          leagues.shopId,
          shops.length > 0 ? shops : ["00000000-0000-0000-0000-000000000000"],
        );
  const [corrections, requests] = await Promise.all([
    approveShops !== "all" && approveShops.length === 0
      ? [{ n: 0 }]
      : db
          .select({ n: count() })
          .from(boosterCorrections)
          .innerJoin(boosterOpenings, eq(boosterOpenings.id, boosterCorrections.openingId))
          .innerJoin(seasonEntries, eq(seasonEntries.id, boosterOpenings.entryId))
          .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
          .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
          .where(
            and(
              eq(boosterCorrections.status, "pending"),
              notSamePerson(seasonEntries.profileId, profileId),
              scoped(approveShops),
            ),
          ),
    grantShops !== "all" && grantShops.length === 0
      ? [{ n: 0 }]
      : db
          .select({ n: count() })
          .from(boosterRequests)
          .innerJoin(seasonEntries, eq(seasonEntries.id, boosterRequests.entryId))
          .innerJoin(seasons, eq(seasons.id, seasonEntries.seasonId))
          .innerJoin(leagues, eq(leagues.id, seasons.leagueId))
          .where(
            and(
              eq(boosterRequests.status, "pending"),
              notSamePerson(seasonEntries.profileId, profileId),
              scoped(grantShops),
            ),
          ),
  ]);
  return corrections[0].n + requests[0].n;
}
