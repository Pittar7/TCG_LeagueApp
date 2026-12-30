import { useTranslations } from "next-intl";
import { playsetState } from "@/server/collection/progress";
import styles from "./Collection.module.css";

/**
 * Licznik „sztuki / zestaw” na karcie, np. „2/3”.
 * Pełny zestaw: znaczek ✓, nadmiar: „+” i inny kolor, niepełny: neutralny.
 * Znaczenie nie opiera się wyłącznie na kolorze, a czytnik ekranu czyta pełne zdanie.
 */
export function CountBadge({ count, playset }: { count: number; playset: number }) {
  const t = useTranslations("Collection.badge");
  const state = playsetState(count, playset);
  const mark = state === "full" ? "✓ " : state === "extra" ? "+ " : "";
  return (
    <span className={`${styles.badge} ${styles[state]}`}>
      <span aria-hidden="true">
        {mark}
        {count}/{playset}
      </span>
      <span className="sr-only">{t(state, { count, playset })}</span>
    </span>
  );
}
