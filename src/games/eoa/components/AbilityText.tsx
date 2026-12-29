import { useTranslations } from "next-intl";
import { parseAbilityText } from "../ability-text";
import styles from "./AbilityText.module.css";

/**
 * Tekst zdolności karty EoA: akapity, koszt {1} jako kółko z cyfrą, {Exhaust} jako oznaczenie.
 * Czytnik ekranu czyta „Koszt 1” i „Exhaust”. Działa po stronie serwera i w przeglądarce.
 */
export function AbilityText({ text }: { text: string }) {
  const t = useTranslations("Games.eoa.abilityTokens");
  const paragraphs = parseAbilityText(text);
  if (paragraphs.length === 0) return null;

  return (
    <div className={styles.text}>
      {paragraphs.map((paragraph, i) => (
        <p key={i}>
          {paragraph.map((segment, j) => {
            switch (segment.type) {
              case "text":
                return <span key={j}>{segment.text}</span>;
              case "cost":
                return (
                  <span
                    key={j}
                    className={styles.cost}
                    role="img"
                    aria-label={t("cost", { amount: segment.amount })}
                  >
                    {segment.amount}
                  </span>
                );
              case "exhaust":
                return (
                  <span key={j} className={styles.exhaust}>
                    {t("exhaust")}
                  </span>
                );
              case "unknown":
                return <span key={j}>{segment.raw}</span>;
            }
          })}
        </p>
      ))}
    </div>
  );
}
