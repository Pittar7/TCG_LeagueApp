// Skrypt kontrolny oficjalnego API Echoes of Astra.
//
// Pobiera dodatki i karty, zapisuje surowe dane do tmp/eoa-api/,
// sprawdza, czy struktura zgadza się z tym, czego oczekuje aplikacja,
// i wypisuje raport. Nic nie zapisuje do bazy.
//
// Uruchomienie: npm run eoa:check
// Kod wyjścia 1 oznacza błędy, przy których import kart trzeba wstrzymać.
//
// Ustalenia, na których opiera się ten skrypt: specyfikacja, punkt 12.30.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const API_BASE = process.env.EOA_API_BASE ?? "https://api.echoesofastra.com";
const OUTPUT_ROOT = path.join(process.cwd(), "tmp", "eoa-api");

// Statystyka -1000 oznacza brak statystyki, -999 wartość zmienną z tekstu karty.
const STAT_NONE = -1000;
const STAT_VARIABLE = -999;

// Oczekiwane pola karty i ich typy.
const CARD_FIELDS = {
  cardId: "string",
  cardName: "string",
  printNumber: "string",
  expansionCode: "string",
  setId: "string",
  finish: "string",
  variant: "string",
  cardType: "string",
  cardSubTypes: "string[]",
  cardAffinity: "string",
  rarity: "string",
  renowned: "boolean",
  statSupplyCost: "number",
  statAttack: "number",
  statHealth: "number",
  statInfluence: "number",
  abilityText: "string",
  flavorText: "string",
  artistName: "string",
  cardImageUrl: "string",
  cardImageLargeUrl: "string",
};

// Oczekiwane pola dodatku i ich typy.
const SET_FIELDS = {
  setId: "string",
  setName: "string",
  releaseDate: "string",
  setImageUrl: "string",
  isPublic: "boolean",
};

// Znane wartości. Nowa wartość to ostrzeżenie, nie błąd: trzeba ją dopisać do modułu gry.
const KNOWN_VALUES = {
  cardType: ["Unit", "Tactic", "Territory", "Item"],
  cardAffinity: ["Lux", "Nox", "Solara", "Caelum", "Terra", "Neutral"],
  rarity: ["Common", "Uncommon", "Rare", "Legendary"],
  finish: ["standard", "foil"],
  variant: ["normal", "serialized", "framebreak", "signature"],
};

// Pola, które muszą być takie same we wszystkich wydaniach jednej nazwy.
const GAME_FIELDS = [
  "cardType",
  "cardSubTypes",
  "cardAffinity",
  "rarity",
  "renowned",
  "statSupplyCost",
  "statAttack",
  "statHealth",
  "statInfluence",
  "abilityText",
];

// Prefiksy kart startowych (bohaterowie starterów).
const STARTER_PREFIXES = ["BP", "UN", "RO"];

// Znane znaczniki w tekście zdolności.
const KNOWN_TOKENS = ["{Exhaust}"];
const NUMBER_TOKEN = /^\{\d+\}$/;

const errors = [];
const warnings = [];

// --- Pobieranie --------------------------------------------------------------

async function fetchApi(endpoint) {
  const url = `${API_BASE}/${endpoint}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  // API zwraca typ text/plain, więc parsujemy ręcznie.
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${url}: odpowiedź nie jest poprawnym JSON-em`);
  }
  if (data.StatusCode !== 200) {
    throw new Error(`${url}: StatusCode ${data.StatusCode}`);
  }
  return { data, text };
}

async function saveRaw(folder, name, text) {
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, name), text, "utf8");
}

function timestamp() {
  // Np. 2026-12-28_1430, czas lokalny.
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_` +
    `${pad(d.getHours())}${pad(d.getMinutes())}`
  );
}

// --- Sprawdzanie -------------------------------------------------------------

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) {
    return value.every((v) => typeof v === "string") ? "string[]" : "array";
  }
  return typeof value;
}

function checkFields(records, expected, label, keyOf) {
  const unknownFields = new Set();
  for (const record of records) {
    for (const [field, type] of Object.entries(expected)) {
      if (!(field in record)) {
        errors.push(`${label} ${keyOf(record)}: brak pola ${field}`);
      } else if (typeOf(record[field]) !== type) {
        errors.push(
          `${label} ${keyOf(record)}: pole ${field} ma typ ${typeOf(record[field])}, oczekiwano ${type}`,
        );
      }
    }
    for (const field of Object.keys(record)) {
      if (!(field in expected)) unknownFields.add(field);
    }
  }
  for (const field of unknownFields) {
    warnings.push(`${label}: nowe pole w API: ${field}`);
  }
}

function checkKnownValues(cards) {
  for (const [field, known] of Object.entries(KNOWN_VALUES)) {
    const found = new Set(cards.map((c) => c[field]));
    for (const value of found) {
      if (!known.includes(value)) {
        warnings.push(`nowa wartość ${field}: ${JSON.stringify(value)}`);
      }
    }
  }
}

function printingKey(card) {
  return [card.expansionCode, card.printNumber, card.finish, card.variant].join("|");
}

function checkUniquePrintings(cards) {
  const seen = new Map();
  for (const card of cards) {
    const key = printingKey(card);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const [key, count] of seen) {
    if (count > 1) errors.push(`wydanie ${key} występuje ${count} razy`);
  }
}

function groupByName(cards) {
  const groups = new Map();
  for (const card of cards) {
    const list = groups.get(card.cardName) ?? [];
    list.push(card);
    groups.set(card.cardName, list);
  }
  return groups;
}

function checkConsistency(groups) {
  for (const [name, printings] of groups) {
    for (const field of GAME_FIELDS) {
      const values = new Set(printings.map((c) => JSON.stringify(c[field])));
      if (values.size > 1) {
        errors.push(
          `karta "${name}": pole ${field} różni się między wydaniami: ${[...values].join(" / ")}`,
        );
      }
    }
  }
}

function checkStats(cards) {
  const statFields = ["statSupplyCost", "statAttack", "statHealth", "statInfluence"];
  for (const card of cards) {
    for (const field of statFields) {
      const value = card[field];
      if (value < 0 && value !== STAT_NONE && value !== STAT_VARIABLE) {
        warnings.push(`${card.cardName}: nieznana wartość specjalna ${field} = ${value}`);
      }
    }
  }
}

function checkExpansions(cards, sets) {
  const setIds = new Set(sets.map((s) => s.setId));
  for (const code of new Set(cards.map((c) => c.expansionCode))) {
    if (!setIds.has(code))
      errors.push(`karty z dodatku ${code}, którego nie ma na liście dodatków`);
  }
}

function abilityTokens(cards) {
  const tokens = new Map();
  for (const card of cards) {
    for (const token of card.abilityText.match(/\{[^}]+\}/g) ?? []) {
      tokens.set(token, (tokens.get(token) ?? 0) + 1);
    }
  }
  for (const token of tokens.keys()) {
    if (!KNOWN_TOKENS.includes(token) && !NUMBER_TOKEN.test(token)) {
      warnings.push(`nowy znacznik w tekście zdolności: ${token}`);
    }
  }
  return tokens;
}

// --- Raport ------------------------------------------------------------------

function countBy(items, keyOf) {
  const counts = new Map();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]));
}

function printSection(title, data) {
  console.log(`\n${title}`);
  console.table(data);
}

function report(cards, sets, groups, tokens, folder) {
  const firstPrintings = [...groups.values()].map((list) => list[0]);

  console.log("\n=== API Echoes of Astra: raport ===");
  console.log(`Adres: ${API_BASE}`);
  console.log(`Surowe dane: ${path.relative(process.cwd(), folder)}`);
  console.log(
    `Dodatki: ${sets.length}, wydania kart: ${cards.length}, unikalne karty: ${groups.size}`,
  );

  printSection(
    "Dodatki",
    sets.map((s) => ({
      kod: s.setId,
      nazwa: s.setName,
      premiera: s.releaseDate,
      publiczny: s.isPublic,
      wydania: cards.filter((c) => c.expansionCode === s.setId).length,
    })),
  );
  printSection(
    "Unikalne karty wg typu",
    countBy(firstPrintings, (c) => c.cardType),
  );
  printSection(
    "Unikalne karty wg frakcji",
    countBy(firstPrintings, (c) => c.cardAffinity),
  );
  printSection(
    "Unikalne karty wg rzadkości",
    countBy(firstPrintings, (c) => c.rarity),
  );
  printSection(
    "Wydania wg dodatku, wykończenia i wariantu",
    countBy(cards, (c) => `${c.expansionCode} ${c.finish} ${c.variant}`),
  );
  printSection("Znaczniki w tekstach zdolności", Object.fromEntries(tokens));

  const starters = firstPrintings.filter((c) =>
    STARTER_PREFIXES.some((prefix) => c.cardId.startsWith(prefix)),
  );
  console.log(`\nKarty startowe (prefiksy ${STARTER_PREFIXES.join(", ")}): ${starters.length}`);
  for (const card of starters) console.log(`  ${card.cardId}  ${card.cardName}`);

  const variable = firstPrintings.filter((c) =>
    [c.statAttack, c.statHealth, c.statInfluence, c.statSupplyCost].includes(STAT_VARIABLE),
  );
  console.log(`\nKarty ze statystyką zmienną (${STAT_VARIABLE}): ${variable.length}`);
  for (const card of variable) console.log(`  ${card.cardName}`);

  const noAbility = firstPrintings.filter((c) => c.abilityText === "").length;
  console.log(`\nKarty bez tekstu zdolności: ${noAbility}`);

  if (warnings.length > 0) {
    console.log(`\nOSTRZEŻENIA (${warnings.length}): do dopisania w module gry`);
    for (const w of warnings) console.log(`  ! ${w}`);
  }
  if (errors.length > 0) {
    console.log(`\nBŁĘDY (${errors.length}): import trzeba wstrzymać`);
    for (const e of errors.slice(0, 50)) console.log(`  x ${e}`);
    if (errors.length > 50) console.log(`  ... i ${errors.length - 50} więcej`);
  } else {
    console.log("\nStruktura zgodna z oczekiwaną. Błędów brak.");
  }
}

// --- Start -------------------------------------------------------------------

async function main() {
  const folder = path.join(OUTPUT_ROOT, timestamp());

  const setsResponse = await fetchApi("getsetsv2");
  const cardsResponse = await fetchApi("getallcardrecords");
  await saveRaw(folder, "sets.json", setsResponse.text);
  await saveRaw(folder, "cards.json", cardsResponse.text);

  const sets = setsResponse.data.Icons;
  const cards = cardsResponse.data.Cards;
  if (!Array.isArray(sets)) throw new Error("getsetsv2: brak listy Icons");
  if (!Array.isArray(cards)) throw new Error("getallcardrecords: brak listy Cards");

  checkFields(sets, SET_FIELDS, "dodatek", (s) => s.setId);
  checkFields(cards, CARD_FIELDS, "karta", (c) => `${c.cardName} (${printingKey(c)})`);

  // Dalsze sprawdzenia mają sens tylko przy poprawnych typach pól.
  const groups = groupByName(cards);
  let tokens = new Map();
  if (errors.length === 0) {
    checkKnownValues(cards);
    checkUniquePrintings(cards);
    checkConsistency(groups);
    checkStats(cards);
    checkExpansions(cards, sets);
    tokens = abilityTokens(cards);
  }

  report(cards, sets, groups, tokens, folder);
  process.exitCode = errors.length > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(`\nNie udało się sprawdzić API: ${error.message}`);
  process.exitCode = 1;
});
