// Czytelny opis wersji karty zamiast technicznego klucza, np.
// "IMP|IMP087|foil|normal" → "Imperion 1st Ed · IMP087 · Foil".

export type PrintingParts = {
  setCode: string;
  printNumber: string;
  finish: string;
  variant: string;
};

/** Rozbija klucz wydania (dodatek|numer|wykończenie|wariant) na części. */
export function parsePrintingKey(key: string): PrintingParts {
  const [setCode = "", printNumber = "", finish = "", variant = ""] = key.split("|");
  return { setCode, printNumber, finish, variant };
}

export type PrintingLabels = {
  setName: (code: string) => string;
  finish: (value: string) => string;
  variant: (value: string) => string;
};

/** „Dodatek · numer · wykończenie”, a wariant tylko, gdy nie jest zwykły. */
export function printingLabel(p: PrintingParts, labels: PrintingLabels): string {
  return [
    labels.setName(p.setCode),
    p.printNumber,
    labels.finish(p.finish),
    p.variant && p.variant !== "normal" ? labels.variant(p.variant) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
