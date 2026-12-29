// Części interfejsu zależne od gry: kolor, tekst zdolności i statystyki karty.
// Osobno od registry.ts, żeby logika gry nie ciągnęła za sobą komponentów.

import type { ComponentType } from "react";

import { AbilityText as EoaAbilityText } from "./eoa/components/AbilityText";
import { CardStats as EoaCardStats } from "./eoa/components/CardStats";
import { ColorLabel as EoaColorLabel } from "./eoa/components/ColorLabel";

export type GameUi = {
  /** Kolor (frakcja) z kropką i nazwą. */
  ColorLabel: ComponentType<{ color: string }>;
  AbilityText: ComponentType<{ text: string }>;
  CardStats: ComponentType<{ cost: number | null; attributes: Record<string, unknown> }>;
};

const UI: Readonly<Record<string, GameUi>> = {
  eoa: { AbilityText: EoaAbilityText, CardStats: EoaCardStats, ColorLabel: EoaColorLabel },
};

export function getGameUi(slug: string): GameUi {
  const ui = UI[slug];
  if (!ui) throw new Error(`Brak interfejsu dla gry: ${slug}`);
  return ui;
}
