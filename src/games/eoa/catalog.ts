// Znane wartości Echoes of Astra, zgodne z oficjalnym API (specyfikacja 12.30).
// Nazwy wyświetlane są w messages/*.json pod kluczem Games.eoa.

import type { GameColor } from "../types";

export const COLORS = [
  { value: "Lux", cssVar: "--color-lux", countsTowardLimit: true },
  { value: "Nox", cssVar: "--color-nox", countsTowardLimit: true },
  { value: "Solara", cssVar: "--color-solara", countsTowardLimit: true },
  { value: "Caelum", cssVar: "--color-caelum", countsTowardLimit: true },
  { value: "Terra", cssVar: "--color-terra", countsTowardLimit: true },
  { value: "Neutral", cssVar: "--color-neutral", countsTowardLimit: false },
] as const satisfies readonly GameColor[];

export const CARD_TYPES = ["Unit", "Tactic", "Territory", "Item"] as const;
export const RARITIES = ["Common", "Uncommon", "Rare", "Legendary"] as const;
export const FINISHES = ["standard", "foil"] as const;
export const VARIANTS = ["normal", "serialized", "framebreak", "signature"] as const;

export type EoaColor = (typeof COLORS)[number]["value"];
export type EoaCardType = (typeof CARD_TYPES)[number];
export type EoaRarity = (typeof RARITIES)[number];
export type EoaFinish = (typeof FINISHES)[number];
export type EoaVariant = (typeof VARIANTS)[number];

/** Prefiksy cardId kart startowych: bohater startera, po jednym na starter. */
export const STARTER_PREFIXES = ["BP", "UN", "RO"] as const;

export function isStarterCardId(cardId: string): boolean {
  return STARTER_PREFIXES.some((prefix) => cardId.startsWith(prefix));
}
