// Tekst zdolności karty. API wstawia znaczniki {1}, {2}, {3} (koszt) i {Exhaust},
// a akapity rozdziela znakami nowej linii (często \r\n).
// Rozbijamy tekst na akapity i fragmenty, żeby interfejs mógł narysować znaczniki jako ikony.

export type AbilitySegment =
  | { type: "text"; text: string }
  | { type: "cost"; amount: number }
  | { type: "exhaust" }
  /** Znacznik, którego jeszcze nie znamy. Wyświetlamy go dosłownie, żeby nic nie zniknęło. */
  | { type: "unknown"; raw: string };

export type AbilityParagraph = AbilitySegment[];

const TOKEN = /\{[^}]*\}/g;
const COST = /^\{(\d+)\}$/;

function parseParagraph(paragraph: string): AbilityParagraph {
  const segments: AbilitySegment[] = [];
  let last = 0;

  for (const match of paragraph.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ type: "text", text: paragraph.slice(last, index) });

    const raw = match[0];
    const cost = COST.exec(raw);
    if (cost) segments.push({ type: "cost", amount: Number(cost[1]) });
    else if (raw === "{Exhaust}") segments.push({ type: "exhaust" });
    else segments.push({ type: "unknown", raw });

    last = index + raw.length;
  }
  if (last < paragraph.length) segments.push({ type: "text", text: paragraph.slice(last) });

  return segments;
}

/** Dzieli tekst na akapity (puste pomija) i każdy akapit na fragmenty. */
export function parseAbilityText(text: string): AbilityParagraph[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(parseParagraph);
}

/** Wersja tekstowa do wyszukiwania i czytników ekranu, np. „{1}” → „1”, „{Exhaust}” → „Exhaust”. */
export function abilityPlainText(text: string): string {
  return parseAbilityText(text)
    .map((paragraph) =>
      paragraph
        .map((s) => {
          switch (s.type) {
            case "text":
              return s.text;
            case "cost":
              return String(s.amount);
            case "exhaust":
              return "Exhaust";
            case "unknown":
              return s.raw;
          }
        })
        .join(""),
    )
    .join("\n");
}
