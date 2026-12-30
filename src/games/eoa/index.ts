// Moduł gry Echoes of Astra.

import type { GameModule } from "../types";
import { abilityPlainText } from "./ability-text";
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
  playsetSize: 3,
  formats: FORMATS,
  validateDeck,
  editableCardFields: [
    { key: "cost", kind: "integer" },
    { key: "attributes.attack", kind: "stat" },
    { key: "attributes.health", kind: "stat" },
    { key: "attributes.influence", kind: "stat" },
    { key: "cardType", kind: "choice", options: CARD_TYPES },
    { key: "attributes.subtypes", kind: "list" },
    { key: "colors", kind: "multiChoice", options: COLORS.map((c) => c.value) },
    { key: "rarity", kind: "choice", options: RARITIES },
    { key: "attributes.renowned", kind: "boolean" },
    { key: "rulesText", kind: "longText" },
    { key: "flavorText", kind: "longText" },
  ],
  rulesPlainText: abilityPlainText,
  cardSubtypes: (attributes) =>
    Array.isArray(attributes.subtypes)
      ? attributes.subtypes.filter((s) => typeof s === "string")
      : [],
  fetchCatalog: fetchEoaCatalog,
} as const satisfies GameModule;
