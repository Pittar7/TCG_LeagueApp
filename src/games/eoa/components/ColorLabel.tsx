import { useTranslations } from "next-intl";
import styles from "./ColorLabel.module.css";

const COLOR_CLASS: Record<string, string | undefined> = {
  Lux: styles.lux,
  Nox: styles.nox,
  Solara: styles.solara,
  Caelum: styles.caelum,
  Terra: styles.terra,
  Neutral: styles.neutral,
};

/** Kolor (frakcja) karty: kropka w kolorze i nazwa, nigdy sam kolor. */
export function ColorLabel({ color }: { color: string }) {
  const t = useTranslations("Games.eoa.colors");
  const label = t.has(color as "Lux") ? t(color as "Lux") : color;
  return (
    <span className={styles.label}>
      <span
        className={`${styles.dot} ${COLOR_CLASS[color] ?? styles.neutral}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
