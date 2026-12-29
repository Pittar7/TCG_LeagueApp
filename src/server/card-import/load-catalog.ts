// Skąd import w aplikacji bierze katalog kart.
//
// Normalnie z modułu gry (dla EoA: oficjalne API). W trybie deweloperskim można
// wskazać folder z plikami zapisanymi przez npm run eoa:check, ustawiając
// CARD_IMPORT_FROM_DIR w .env.local, np. gdy API nie działa albo do testów.

import { eoaCatalogFromFiles } from "@/games/eoa/source-files";
import { getGame } from "@/games/registry";
import type { CatalogResult } from "@/games/types";

export async function loadCatalog(gameSlug: string): Promise<CatalogResult> {
  const folder =
    process.env.NODE_ENV === "development" ? process.env.CARD_IMPORT_FROM_DIR : undefined;
  if (folder && gameSlug === "eoa") return eoaCatalogFromFiles(folder);
  return getGame(gameSlug).fetchCatalog();
}
