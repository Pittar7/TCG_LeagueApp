// Moduł gry Echoes of Astra.

import type { GameModule } from "../types";
import { CARD_TYPES, COLORS, FINISHES, RARITIES, VARIANTS } from "./catalog";
import { FORMATS, validateDeck } from "./deck-rules";
import { fetchEoaCatalog } from "./source";

export const eoa = {
  slug: "eoa",
  name: "Echoes of Astra",
  rulesUrl: "https://echoesofastra.notion.site",
  colors: COLORS,
  cardTypes: CARD_TYPES,
  rarities: RARITIES,
  finishes: FINISHES,
  variants: VARIANTS,
  boosterSize: { min: 12, max: 12 },
  starterSize: 50,
  formats: FORMATS,
  validateDeck,
  cardSubtypes: (attributes) =>
    Array.isArray(attributes.subtypes)
      ? attributes.subtypes.filter((s) => typeof s === "string")
      : [],
  fetchCatalog: fetchEoaCatalog,
} as const satisfies GameModule;
