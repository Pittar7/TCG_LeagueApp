// Katalog kart Echoes of Astra z oficjalnego API, w formacie wspólnym dla importu.

import type { CardCatalog, CatalogResult } from "../types";
import type { Stat } from "./stats";
import { EOA_API_BASE, checkApiData, groupCards, toSet, type ApiCard, type ApiSet } from "./api";

/** Cechy karty EoA zapisywane w cards.attributes. */
export type EoaAttributes = {
  subtypes: string[];
  renowned: boolean;
  costVariable: boolean;
  attack: Stat;
  health: Stat;
  influence: Stat;
};

/** Zamienia sprawdzone dane z API na wspólny katalog. */
export function toCatalog(sets: readonly ApiSet[], cards: readonly ApiCard[]): CardCatalog {
  const grouped = groupCards(cards);

  return {
    sets: sets.map(toSet).sort((a, b) => a.code.localeCompare(b.code, "en")),
    cards: grouped.map(({ card }) => {
      const attributes: EoaAttributes = {
        subtypes: card.subtypes,
        renowned: card.renowned,
        costVariable: card.cost.kind === "variable",
        attack: card.attack,
        health: card.health,
        influence: card.influence,
      };
      return {
        name: card.name,
        cardType: card.type,
        colors: [card.color],
        rarity: card.rarity,
        cost: card.cost.kind === "value" ? card.cost.value : null,
        rulesText: card.abilityText,
        rulesPlain: card.abilityPlain,
        flavorText: card.flavorText,
        attributes,
      };
    }),
    printings: grouped.flatMap(({ card, printings }) =>
      printings.map((p) => ({
        key: p.key,
        cardName: card.name,
        setCode: p.setCode,
        externalId: p.externalId,
        printNumber: p.printNumber,
        finish: p.finish,
        variant: p.variant,
        artist: p.artist,
        imageUrl: p.imageUrl || null,
        imageLargeUrl: p.imageLargeUrl || null,
        isStarterCard: p.isStarterCard,
      })),
    ),
  };
}

/** Sprawdza surowe odpowiedzi API i buduje katalog. Bez sieci, do testów i importu z plików. */
export function catalogFromResponses(
  setsResponse: unknown,
  cardsResponse: unknown,
  source: string,
): CatalogResult {
  const checked = checkApiData(setsResponse, cardsResponse);
  if (!checked.sets || !checked.cards) {
    return { source, errors: checked.errors, warnings: checked.warnings };
  }
  return {
    source,
    errors: [],
    warnings: checked.warnings,
    catalog: toCatalog(checked.sets, checked.cards),
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  // API zwraca typ text/plain, więc parsujemy ręcznie.
  const data = JSON.parse(await response.text()) as { StatusCode?: number };
  if (data.StatusCode !== 200) throw new Error(`${url}: StatusCode ${data.StatusCode}`);
  return data;
}

/** Pobiera katalog z oficjalnego API. Błąd sieci zwraca jako błąd importu. */
export async function fetchEoaCatalog(): Promise<CatalogResult> {
  const source = "eoa-api";
  try {
    const [sets, cards] = await Promise.all([
      fetchJson(`${EOA_API_BASE}/getsetsv2`),
      fetchJson(`${EOA_API_BASE}/getallcardrecords`),
    ]);
    return catalogFromResponses(sets, cards, source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { source, errors: [`Nie udało się pobrać danych z API: ${message}`], warnings: [] };
  }
}
