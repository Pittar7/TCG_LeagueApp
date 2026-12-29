// Katalog EoA z plików zapisanych przez npm run eoa:check (sets.json, cards.json).
// Osobny plik, bo używa systemu plików: nie może trafić do kodu przeglądarki.

import { readFile } from "node:fs/promises";
import path from "node:path";

import type { CatalogResult } from "../types";
import { catalogFromResponses } from "./source";

export async function eoaCatalogFromFiles(folder: string): Promise<CatalogResult> {
  const absolute = path.resolve(folder);
  const source = `eoa-api (pliki z ${path.relative(process.cwd(), absolute) || "."})`;
  try {
    const read = async (name: string) =>
      JSON.parse(await readFile(path.join(absolute, name), "utf8")) as unknown;
    return catalogFromResponses(await read("sets.json"), await read("cards.json"), source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { source, errors: [`Nie udało się odczytać plików: ${message}`], warnings: [] };
  }
}
