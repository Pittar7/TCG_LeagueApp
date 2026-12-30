import { useTranslations } from "next-intl";
import { playsetState } from "@/server/collection/progress";
import styles from "./Collection.module.css";

/**
 * Licznik „sztuki / zestaw” na karcie, np. „2/3”.
 * Pełny zestaw: znaczek ✓, nadmiar: „+” i inny kolor, niepełny: neutralny.
 * Znaczenie nie opiera się wyłącznie na kolorze, a czytnik ekranu czyta pełne zdanie.
 */
export function CountBadge({
  count,
  playset,
  sideboard = false,
  deck = false,
}: {
  count: number;
  /** Mianownik: pełny zestaw albo (przy porównaniu z talią) liczba sztuk w talii. */
  playset: number;
  /** Karta jest (także) w sideboardzie porównywanej talii. */
  sideboard?: boolean;
  /** Porównanie z talią: inny opis dla czytnika ekranu. */
  deck?: boolean;
}) {
  const t = useTranslations(deck ? "Collection.deckBadge" : "Collection.badge");
  const state = playsetState(count, playset);
  const mark = state === "full" ? "✓ " : state === "extra" ? "+ " : "";
  return (
    <span className={`${styles.badge} ${styles[state]}`}>
      <span aria-hidden="true">
        {mark}
        {count}/{playset}
        {sideboard && " SB"}
      </span>
      <span className="sr-only">{t(state, { count, playset })}</span>
    </span>
  );
}
