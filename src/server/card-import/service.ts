// Import kart w dwóch krokach: podgląd (nic nie zmienia w kartach) i zapis.
//
// Podgląd porównuje bazę z katalogiem ze źródła i zapisuje listę zmian w card_imports.
// Zapis wprowadza dokładnie te zmiany, w jednej transakcji, pod warunkiem że baza
// nie zmieniła się od podglądu. Każdy zapis i anulowanie trafiają do audit_log.

import { and, desc, eq } from "drizzle-orm";

import { auditLog, cardImports, games } from "@/db/schema";
import type { CatalogResult } from "@/games/types";

import {
  computeChanges,
  fingerprint,
  hasChanges,
  overviewOf,
  readOverview,
  summarize,
  type ImportOverview,
  type ImportChanges,
  type ImportSummary,
} from "./diff";
import { applyCatalogChanges, loadCatalogState, type Db } from "./repository";
import { skippedSetCodes, withoutSkippedSets } from "@/server/card-rules/apply";
import { listActiveRules } from "@/server/card-rules/service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ImportPreview = {
  /** Brak id: podgląd nie został zapisany, bo źródło zwróciło błędy albo nie ma zmian. */
  importId: string | null;
  source: string;
  errors: string[];
  warnings: string[];
  summary: ImportSummary | null;
  overview: ImportOverview | null;
  changes: ImportChanges | null;
};

export class CardImportError extends Error {
  constructor(
    message: string,
    readonly code: "not-found" | "not-preview" | "stale" | "unknown-game",
  ) {
    super(message);
  }
}

async function gameIdFor(db: Db, gameSlug: string): Promise<string> {
  const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, gameSlug));
  if (!game)
    throw new CardImportError(
      `Brak gry ${gameSlug} w bazie. Uruchom npm run db:seed.`,
      "unknown-game",
    );
  return game.id;
}

/**
 * Tworzy podgląd importu z gotowego katalogu (pobranego z API albo z plików).
 * Gdy źródło ma błędy albo nie ma żadnych zmian, nic nie zapisuje.
 */
export async function createImportPreview(
  db: Db,
  params: { gameSlug: string; result: CatalogResult; actorId?: string | null },
): Promise<ImportPreview> {
  const { gameSlug, result, actorId = null } = params;
  const empty = { source: result.source, errors: result.errors, warnings: result.warnings };

  if (result.errors.length > 0 || !result.catalog) {
    return { ...empty, importId: null, summary: null, overview: null, changes: null };
  }

  const gameId = await gameIdFor(db, gameSlug);
  const state = await loadCatalogState(db, gameId);

  // Pomijane dodatki wypadają z katalogu przed porównaniem (specyfikacja 12.43).
  const skippedCodes = skippedSetCodes(await listActiveRules(db, gameSlug));
  const { catalog, skipped } = withoutSkippedSets(result.catalog, skippedCodes);

  const changes = computeChanges(state, catalog);
  const summary = summarize(changes);
  const overview: ImportOverview = {
    ...overviewOf(changes, catalog),
    ...(skipped.sets.length > 0 && {
      skipped: {
        sets: result.catalog.sets
          .filter((s) => skipped.sets.includes(s.code))
          .map((s) => ({ code: s.code, name: s.name })),
        printings: skipped.printings,
        cards: skipped.cards.length,
      },
    }),
  };

  if (!hasChanges(summary)) return { ...empty, importId: null, summary, overview, changes };

  const [row] = await db
    .insert(cardImports)
    .values({
      gameId,
      source: result.source,
      baseFingerprint: fingerprint(state),
      summary: overview,
      changes,
      warnings: result.warnings,
      createdBy: actorId,
    })
    .returning({ id: cardImports.id });

  return { ...empty, importId: row.id, summary, overview, changes };
}

/** Zapisuje zmiany z podglądu. Odrzuca podgląd zapisany lub anulowany wcześniej i podgląd nieaktualny. */
export async function applyImport(
  db: Db,
  params: { importId: string; actorId?: string | null },
): Promise<ImportSummary> {
  const { importId, actorId = null } = params;
  if (!UUID.test(importId)) throw new CardImportError("Nie ma takiego importu.", "not-found");

  return db.transaction(async (tx) => {
    // Blokada wiersza: dwa równoczesne zapisy tego samego podglądu nie przejdą.
    const [preview] = await tx
      .select()
      .from(cardImports)
      .where(eq(cardImports.id, importId))
      .for("update");

    if (!preview) throw new CardImportError("Nie ma takiego importu.", "not-found");
    if (preview.status !== "preview") {
      throw new CardImportError("Ten import został już zapisany albo anulowany.", "not-preview");
    }

    const state = await loadCatalogState(tx, preview.gameId);
    if (fingerprint(state) !== preview.baseFingerprint) {
      throw new CardImportError(
        "Karty w bazie zmieniły się od utworzenia podglądu. Zrób nowy podgląd.",
        "stale",
      );
    }

    await applyCatalogChanges(tx, preview.gameId, preview.changes as ImportChanges);

    await tx
      .update(cardImports)
      .set({ status: "applied", finishedBy: actorId, finishedAt: new Date() })
      .where(eq(cardImports.id, importId));

    await tx.insert(auditLog).values({
      actorId,
      action: "cards.import.apply",
      targetType: "card_import",
      targetId: importId,
      after: { source: preview.source, summary: preview.summary },
    });

    return readOverview(preview.summary).counts;
  });
}

/** Anuluje podgląd. Karty się nie zmieniają. */
export async function cancelImport(
  db: Db,
  params: { importId: string; actorId?: string | null },
): Promise<void> {
  const { importId, actorId = null } = params;
  if (!UUID.test(importId))
    throw new CardImportError("Nie ma takiego podglądu do anulowania.", "not-preview");

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(cardImports)
      .set({ status: "cancelled", finishedBy: actorId, finishedAt: new Date() })
      .where(and(eq(cardImports.id, importId), eq(cardImports.status, "preview")))
      .returning({ id: cardImports.id });

    if (!updated)
      throw new CardImportError("Nie ma takiego podglądu do anulowania.", "not-preview");

    await tx.insert(auditLog).values({
      actorId,
      action: "cards.import.cancel",
      targetType: "card_import",
      targetId: importId,
    });
  });
}

/** Ostatnie importy gry, najnowsze pierwsze. */
export async function listImports(db: Db, gameSlug: string, limit = 20) {
  const gameId = await gameIdFor(db, gameSlug);
  return db
    .select({
      id: cardImports.id,
      status: cardImports.status,
      source: cardImports.source,
      summary: cardImports.summary,
      createdAt: cardImports.createdAt,
      finishedAt: cardImports.finishedAt,
    })
    .from(cardImports)
    .where(eq(cardImports.gameId, gameId))
    .orderBy(desc(cardImports.createdAt))
    .limit(limit);
}

/** Jeden import z pełną listą zmian albo null, gdy nie istnieje (także przy błędnym id). */
export async function getImport(db: Db, importId: string) {
  if (!UUID.test(importId)) return null;
  const [row] = await db.select().from(cardImports).where(eq(cardImports.id, importId));
  if (!row) return null;
  return {
    ...row,
    overview: readOverview(row.summary),
    changes: row.changes as ImportChanges,
    warnings: row.warnings as string[],
  };
}

export type ImportRecord = NonNullable<Awaited<ReturnType<typeof getImport>>>;
