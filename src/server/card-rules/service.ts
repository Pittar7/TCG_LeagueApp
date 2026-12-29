// Reguły admina dla kart (poprawki, ukrywanie, pomijane dodatki) oraz usuwanie kart.
// Każda zmiana w jednej transakcji z wpisem w audit_log. Reguł nie usuwamy, tylko odwołujemy.

import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { auditLog, cardPrintings, cardRules, cardSets, cards, games } from "@/db/schema";
import { getGame } from "@/games/registry";
import type { Db, Tx } from "@/server/card-import/repository";

import { parseFieldValue, type ActiveRule } from "./apply";

export type CardRuleErrorCode =
  | "unknown-game"
  | "unknown-card"
  | "unknown-field"
  | "invalid-value"
  | "reason-required"
  | "in-use"
  | "confirm-mismatch"
  | "not-found";

export class CardRuleError extends Error {
  constructor(
    readonly code: CardRuleErrorCode,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

const MIN_REASON = 3;

function checkReason(reason: string): string {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_REASON) throw new CardRuleError("reason-required");
  return trimmed.slice(0, 500);
}

async function gameIdFor(db: Db | Tx, gameSlug: string): Promise<string> {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) throw new CardRuleError("unknown-game", gameSlug);
  return game.id;
}

/** Obowiązujące reguły gry. */
export async function listActiveRules(db: Db, gameSlug: string): Promise<ActiveRule[]> {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) return [];
  return db
    .select({
      kind: cardRules.kind,
      target: cardRules.target,
      field: cardRules.field,
      value: cardRules.value,
    })
    .from(cardRules)
    .where(and(eq(cardRules.gameId, game.id), isNull(cardRules.revokedAt)));
}

/** Obowiązujące reguły ze szczegółami, do listy w Panelu. */
export async function listActiveRulesDetailed(db: Db, gameSlug: string) {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game) return [];
  return db
    .select()
    .from(cardRules)
    .where(and(eq(cardRules.gameId, game.id), isNull(cardRules.revokedAt)))
    .orderBy(cardRules.kind, cardRules.target, cardRules.field);
}

async function revokeActive(
  tx: Tx,
  gameId: string,
  kind: ActiveRule["kind"],
  target: string,
  field: string | null,
  actorId: string | null,
) {
  return tx
    .update(cardRules)
    .set({ revokedAt: new Date(), revokedBy: actorId })
    .where(
      and(
        eq(cardRules.gameId, gameId),
        eq(cardRules.kind, kind),
        eq(cardRules.target, target),
        field === null ? isNull(cardRules.field) : eq(cardRules.field, field),
        isNull(cardRules.revokedAt),
      ),
    )
    .returning({ id: cardRules.id, value: cardRules.value });
}

export type FieldChange = {
  field: string;
  /** Tekst z formularza. null oznacza „przywróć dane ze źródła” (odwołanie poprawki). */
  raw: string | string[] | null;
};

/** Zapisuje poprawki pól jednej karty: nowe wartości i odwołania, jednym powodem. */
export async function saveCardCorrections(
  db: Db,
  params: {
    gameSlug: string;
    cardName: string;
    changes: FieldChange[];
    reason: string;
    actorId?: string | null;
  },
) {
  const { gameSlug, cardName, changes, actorId = null } = params;
  const reason = checkReason(params.reason);
  const editable = new Map(getGame(gameSlug).editableCardFields.map((f) => [f.key, f]));

  const parsed = changes.map((change) => {
    const field = editable.get(change.field);
    if (!field) throw new CardRuleError("unknown-field", change.field);
    if (change.raw === null) return { field: change.field, value: undefined };
    const result = parseFieldValue(field, change.raw);
    if (!result.ok) throw new CardRuleError("invalid-value", change.field);
    return { field: change.field, value: result.value };
  });

  await db.transaction(async (tx) => {
    const gameId = await gameIdFor(tx, gameSlug);
    const [card] = await tx
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.gameId, gameId), eq(cards.name, cardName)));
    if (!card) throw new CardRuleError("unknown-card", cardName);

    for (const change of parsed) {
      const revoked = await revokeActive(tx, gameId, "card_field", cardName, change.field, actorId);
      if (change.value !== undefined) {
        await tx.insert(cardRules).values({
          gameId,
          kind: "card_field",
          target: cardName,
          field: change.field,
          value: change.value,
          reason,
          createdBy: actorId,
        });
      }
      await tx.insert(auditLog).values({
        actorId,
        action: change.value === undefined ? "cards.correction.revoke" : "cards.correction.set",
        targetType: "card",
        targetId: cardName,
        before: revoked[0] ? { field: change.field, value: revoked[0].value } : null,
        after:
          change.value === undefined
            ? { field: change.field, reason }
            : { field: change.field, value: change.value, reason },
      });
    }
  });
}

/** Ukrywa albo pokazuje kartę. */
export async function setCardHidden(
  db: Db,
  params: {
    gameSlug: string;
    cardName: string;
    hidden: boolean;
    reason: string;
    actorId?: string | null;
  },
) {
  const { gameSlug, cardName, hidden, actorId = null } = params;
  const reason = checkReason(params.reason);

  await db.transaction(async (tx) => {
    const gameId = await gameIdFor(tx, gameSlug);
    const revoked = await revokeActive(tx, gameId, "hide_card", cardName, null, actorId);
    if (hidden) {
      await tx
        .insert(cardRules)
        .values({ gameId, kind: "hide_card", target: cardName, reason, createdBy: actorId });
    }
    if (hidden || revoked.length > 0) {
      await tx.insert(auditLog).values({
        actorId,
        action: hidden ? "cards.hide" : "cards.unhide",
        targetType: "card",
        targetId: cardName,
        after: { reason },
      });
    }
  });
}

/** Ustawia listę pomijanych dodatków: dodaje nowe reguły i odwołuje te, których już nie ma na liście. */
export async function setSkippedSets(
  db: Db,
  params: { gameSlug: string; codes: string[]; reason: string; actorId?: string | null },
) {
  const { gameSlug, actorId = null } = params;
  const wanted = new Set(params.codes);

  await db.transaction(async (tx) => {
    const gameId = await gameIdFor(tx, gameSlug);
    const current = await tx
      .select({ target: cardRules.target })
      .from(cardRules)
      .where(
        and(
          eq(cardRules.gameId, gameId),
          eq(cardRules.kind, "skip_set"),
          isNull(cardRules.revokedAt),
        ),
      );
    const currentCodes = new Set(current.map((r) => r.target));
    const toAdd = [...wanted].filter((code) => !currentCodes.has(code));
    const toRemove = [...currentCodes].filter((code) => !wanted.has(code));
    if (toAdd.length + toRemove.length === 0) return;

    const reason = checkReason(params.reason);
    for (const code of toRemove) await revokeActive(tx, gameId, "skip_set", code, null, actorId);
    for (const code of toAdd) {
      await tx
        .insert(cardRules)
        .values({ gameId, kind: "skip_set", target: code, reason, createdBy: actorId });
    }
    await tx.insert(auditLog).values({
      actorId,
      action: "cards.skipped-sets.set",
      targetType: "game",
      targetId: gameSlug,
      before: { skipped: [...currentCodes].sort() },
      after: { skipped: [...wanted].sort(), reason },
    });
  });
}

/** Odwołuje jedną regułę (lista w Panelu). */
export async function revokeRule(db: Db, params: { ruleId: string; actorId?: string | null }) {
  const { ruleId, actorId = null } = params;
  if (!/^[0-9a-f-]{36}$/i.test(ruleId)) throw new CardRuleError("not-found");
  await db.transaction(async (tx) => {
    const [rule] = await tx
      .update(cardRules)
      .set({ revokedAt: new Date(), revokedBy: actorId })
      .where(and(eq(cardRules.id, ruleId), isNull(cardRules.revokedAt)))
      .returning();
    if (!rule) throw new CardRuleError("not-found");
    await tx.insert(auditLog).values({
      actorId,
      action: "cards.rule.revoke",
      targetType: "card_rule",
      targetId: ruleId,
      before: {
        kind: rule.kind,
        target: rule.target,
        field: rule.field,
        value: rule.value,
        reason: rule.reason,
      },
    });
  });
}

// --- Usuwanie (specyfikacja 12.44) -------------------------------------------------

const FOREIGN_KEY_VIOLATION = "23503";

function isInUse(error: unknown): boolean {
  const code =
    (error as { code?: string; cause?: { code?: string } })?.code ??
    (error as { cause?: { code?: string } })?.cause?.code;
  return code === FOREIGN_KEY_VIOLATION;
}

/** Odwołuje reguły usuwanych kart (zostają w historii), żeby nie działały na kartę zaimportowaną od nowa. */
async function revokeCardRules(
  tx: Tx,
  gameId: string,
  names: string[] | "all",
  actorId: string | null,
) {
  const kinds = inArray(cardRules.kind, ["card_field", "hide_card"]);
  await tx
    .update(cardRules)
    .set({ revokedAt: new Date(), revokedBy: actorId })
    .where(
      and(
        eq(cardRules.gameId, gameId),
        kinds,
        isNull(cardRules.revokedAt),
        names === "all" ? sql`true` : inArray(cardRules.target, names),
      ),
    );
}

/**
 * Usuwa kartę z wszystkimi wersjami. Działa tylko, gdy karta nie jest nigdzie użyta:
 * pilnują tego klucze obce w bazie (kolekcje, talie, boostery), więc użyta karta zgłasza „in-use”.
 */
export async function deleteCard(
  db: Db,
  params: { gameSlug: string; cardName: string; actorId?: string | null },
) {
  const { gameSlug, cardName, actorId = null } = params;
  try {
    await db.transaction(async (tx) => {
      const gameId = await gameIdFor(tx, gameSlug);
      const [card] = await tx
        .select()
        .from(cards)
        .where(and(eq(cards.gameId, gameId), eq(cards.name, cardName)));
      if (!card) throw new CardRuleError("unknown-card", cardName);
      const printings = await tx
        .delete(cardPrintings)
        .where(eq(cardPrintings.cardId, card.id))
        .returning({ key: cardPrintings.key });
      await tx.delete(cards).where(eq(cards.id, card.id));
      await revokeCardRules(tx, gameId, [cardName], actorId);
      await tx.insert(auditLog).values({
        actorId,
        action: "cards.delete",
        targetType: "card",
        targetId: cardName,
        before: {
          card: { ...card, createdAt: undefined, updatedAt: undefined },
          printings: printings.map((p) => p.key),
        },
      });
    });
  } catch (error) {
    if (isInUse(error)) throw new CardRuleError("in-use", cardName);
    throw error;
  }
}

/**
 * Usuwa wszystkie karty, wersje i dodatki gry. Wymaga wpisania nazwy gry.
 * Historia importów i pomijane dodatki zostają. Działa tylko, gdy żadna karta nie jest użyta.
 */
export async function clearCardDatabase(
  db: Db,
  params: { gameSlug: string; confirmName: string; actorId?: string | null },
) {
  const { gameSlug, actorId = null } = params;
  const game = getGame(gameSlug);
  if (params.confirmName.trim() !== game.name) throw new CardRuleError("confirm-mismatch");

  try {
    return await db.transaction(async (tx) => {
      const gameId = await gameIdFor(tx, gameSlug);
      const setIds = (
        await tx.select({ id: cardSets.id }).from(cardSets).where(eq(cardSets.gameId, gameId))
      ).map((s) => s.id);
      const printings = setIds.length
        ? await tx
            .delete(cardPrintings)
            .where(inArray(cardPrintings.setId, setIds))
            .returning({ id: cardPrintings.id })
        : [];
      const removedCards = await tx
        .delete(cards)
        .where(eq(cards.gameId, gameId))
        .returning({ id: cards.id });
      const removedSets = await tx
        .delete(cardSets)
        .where(eq(cardSets.gameId, gameId))
        .returning({ id: cardSets.id });
      await revokeCardRules(tx, gameId, "all", actorId);
      const counts = {
        cards: removedCards.length,
        printings: printings.length,
        sets: removedSets.length,
      };
      await tx.insert(auditLog).values({
        actorId,
        action: "cards.clear",
        targetType: "game",
        targetId: gameSlug,
        before: counts,
      });
      return counts;
    });
  } catch (error) {
    if (isInUse(error)) throw new CardRuleError("in-use");
    throw error;
  }
}
