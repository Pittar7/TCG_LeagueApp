// Import kart z terminala.
//
//   npm run cards:import                        podgląd zmian, nic nie zapisuje
//   npm run cards:import -- --apply             zapisuje zmiany w bazie
//   npm run cards:import -- --from tmp/eoa-api/2026-12-29_0929
//                                               dane z plików zapisanych przez eoa:check zamiast z API
//
// Na razie tylko Echoes of Astra. W aplikacji ten sam import jest w Panelu (Import kart).

import { parseArgs } from "node:util";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/db/schema";
import { games } from "@/db/schema";
import { fetchEoaCatalog } from "@/games/eoa/source";
import { eoaCatalogFromFiles } from "@/games/eoa/source-files";
import type { CatalogResult } from "@/games/types";
import {
  computeChanges,
  hasChanges,
  summarize,
  type ImportChanges,
} from "@/server/card-import/diff";
import { loadCatalogState } from "@/server/card-import/repository";
import { applyImport, createImportPreview } from "@/server/card-import/service";
import { skippedSetCodes, withoutSkippedSets } from "@/server/card-rules/apply";
import { listActiveRules } from "@/server/card-rules/service";

const GAME_SLUG = "eoa";

const { values: args } = parseArgs({
  options: {
    apply: { type: "boolean", default: false },
    from: { type: "string" },
  },
});

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Brak pliku .env.local. Opis w .env.example.");
  process.exit(1);
}
const DIRECT_URL = process.env.DIRECT_URL;
if (!DIRECT_URL) {
  console.error("Brak DIRECT_URL w .env.local.");
  process.exit(1);
}

async function loadCatalog(): Promise<CatalogResult> {
  return args.from ? eoaCatalogFromFiles(args.from) : fetchEoaCatalog();
}

function printChanges(changes: ImportChanges) {
  const summary = summarize(changes);
  const labels = { sets: "Dodatki", cards: "Karty", printings: "Wydania" } as const;

  console.table(
    Object.fromEntries(
      Object.entries(summary).map(([kind, s]) => [
        labels[kind as keyof typeof labels],
        { nowe: s.added, zmienione: s.changed, wracają: s.restored, brakujące: s.missing },
      ]),
    ),
  );

  const preview = <T>(title: string, items: T[], show: (item: T) => string) => {
    if (items.length === 0) return;
    console.log(`\n${title} (${items.length}):`);
    for (const item of items.slice(0, 15)) console.log(`  ${show(item)}`);
    if (items.length > 15) console.log(`  ... i ${items.length - 15} więcej`);
  };

  preview(
    "Nowe karty",
    changes.cards.added,
    (c) => `${c.name} (${c.cardType}, ${c.colors.join("/")})`,
  );
  preview("Zmienione karty", changes.cards.changed, (c) =>
    [
      c.key,
      c.restored ? "(wraca)" : "",
      ...c.changes.map(
        (f) => `\n      ${f.field}: ${JSON.stringify(f.before)} → ${JSON.stringify(f.after)}`,
      ),
    ]
      .filter(Boolean)
      .join(" "),
  );
  preview("Karty, których źródło już nie podaje", changes.cards.missing, (name) => name);
  preview("Brakujące wydania", changes.printings.missing, (key) => key);
  preview("Nowe dodatki", changes.sets.added, (s) => `${s.code} ${s.name}`);
}

// Całość w funkcji: tsx uruchamia ten plik jako CommonJS, gdzie nie ma await na najwyższym poziomie.
async function main(url: string) {
  const client = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });
  const db = drizzle({ client, schema });

  try {
    const result = await loadCatalog();
    console.log(`Źródło: ${result.source}`);
    for (const warning of result.warnings) console.log(`  ! ${warning}`);

    if (result.errors.length > 0 || !result.catalog) {
      console.log("\nBŁĘDY, import wstrzymany:");
      for (const error of result.errors.slice(0, 30)) console.log(`  x ${error}`);
      process.exitCode = 1;
    } else if (!args.apply) {
      const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, GAME_SLUG));
      if (!game) throw new Error("Brak gry eoa w bazie. Uruchom npm run db:seed.");
      // Pomijane dodatki (ustawienie admina) tak samo jak w imporcie z Panelu.
      const skip = skippedSetCodes(await listActiveRules(db, GAME_SLUG));
      const { catalog, skipped } = withoutSkippedSets(result.catalog, skip);
      if (skipped.sets.length > 0)
        console.log(
          `Pominięte zgodnie z ustawieniami: ${skipped.sets.join(", ")} (wersje kart: ${skipped.printings})`,
        );
      const changes = computeChanges(await loadCatalogState(db, game.id), catalog);
      printChanges(changes);
      console.log(
        hasChanges(summarize(changes))
          ? "\nTo był podgląd. Zapis: npm run cards:import -- --apply"
          : "\nBaza jest aktualna, brak zmian.",
      );
    } else {
      const preview = await createImportPreview(db, { gameSlug: GAME_SLUG, result });
      if (!preview.importId || !preview.changes) {
        console.log("\nBaza jest aktualna, brak zmian.");
      } else {
        printChanges(preview.changes);
        await applyImport(db, { importId: preview.importId });
        console.log(`\nZapisano. Import ${preview.importId}, wpis w logu zmian.`);
      }
    }
  } catch (error) {
    console.error(`\nImport nieudany: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await client.end({ timeout: 5 });
  }
}

void main(DIRECT_URL);
