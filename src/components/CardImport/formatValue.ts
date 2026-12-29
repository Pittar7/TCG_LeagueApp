// Czytelny zapis wartości z listy zmian importu („było → będzie”).

export type ValueLabels = { yes: string; no: string; empty: string };

const MAX_LENGTH = 160;

function isStat(value: unknown): value is { kind: string; value?: number } {
  return typeof value === "object" && value !== null && "kind" in value;
}

function formatInner(value: unknown, labels: ValueLabels): string {
  if (value === null || value === undefined || value === "") return labels.empty;
  if (typeof value === "boolean") return value ? labels.yes : labels.no;
  if (typeof value === "number" || typeof value === "string") return String(value);
  if (Array.isArray(value)) {
    return value.length === 0 ? labels.empty : value.map((v) => formatInner(v, labels)).join(", ");
  }
  if (isStat(value)) {
    if (value.kind === "value") return String(value.value);
    if (value.kind === "variable") return "X";
    return "–";
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${formatInner(v, labels)}`)
      .join("; ");
  }
  return String(value);
}

/** Wartość jako krótki tekst. Długie teksty są przycinane z wielokropkiem. */
export function formatValue(value: unknown, labels: ValueLabels): string {
  const text = formatInner(value, labels).replace(/\s+/g, " ").trim();
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;
}
