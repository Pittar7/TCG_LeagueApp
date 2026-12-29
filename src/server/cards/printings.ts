// Wybór domyślnego wydania karty: to jego grafika jest na liście, a talie z importu
// dostają je jako wersję karty (specyfikacja 12.40).

export type PrintingForChoice = {
  finish: string;
  variant: string;
  printNumber: string;
  key: string;
  status: string;
  /** Data premiery dodatku albo null. */
  setReleaseDate: string | null;
};

/**
 * Kolejność: aktywne przed brakującymi, wariant zwykły przed specjalnymi,
 * wykończenie zwykłe przed foilem, wcześniejszy dodatek, numer, klucz.
 */
export function comparePrintings(a: PrintingForChoice, b: PrintingForChoice): number {
  const flag = (value: boolean) => (value ? 0 : 1);
  return (
    flag(a.status === "active") - flag(b.status === "active") ||
    flag(a.variant === "normal") - flag(b.variant === "normal") ||
    flag(a.finish === "standard") - flag(b.finish === "standard") ||
    (a.setReleaseDate ?? "9999").localeCompare(b.setReleaseDate ?? "9999") ||
    a.printNumber.localeCompare(b.printNumber, "en", { numeric: true }) ||
    a.key.localeCompare(b.key)
  );
}

export function defaultPrinting<T extends PrintingForChoice>(
  printings: readonly T[],
): T | undefined {
  return [...printings].sort(comparePrintings)[0];
}
