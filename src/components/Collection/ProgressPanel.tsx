import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Progress, Ratio } from "@/server/collection/progress";
import styles from "./Collection.module.css";

/** Mały kafelek: nazwa, liczba „27 / 165”, cienki pasek i ile brakuje. */
function Tile({ label, ratio, missingKey }: { label: string; ratio: Ratio; missingKey: string }) {
  const t = useTranslations("Collection");
  const percent = ratio.total === 0 ? 0 : Math.round((ratio.owned / ratio.total) * 100);
  return (
    <div className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      <strong className={styles.tileValue}>
        {ratio.owned}
        <span className={styles.tileTotal}> / {ratio.total}</span>
      </strong>
      <progress max={ratio.total || 1} value={ratio.owned} className={styles.progress}>
        {percent}%
      </progress>
      <span className={styles.hint}>
        {ratio.owned >= ratio.total
          ? t("complete")
          : t(missingKey, { count: ratio.total - ratio.owned })}
      </span>
    </div>
  );
}

/** Postęp kolekcji: zawsze z całej kolekcji, niezależnie od filtrów (specyfikacja 12.28). */
export function ProgressPanel({
  progress,
  playset,
  setNames,
  rarityLabel,
  colorsLabel,
  children,
}: {
  progress: Progress;
  playset: number;
  setNames: Map<string, string>;
  rarityLabel: (rarity: string) => string;
  colorsLabel: string;
  /** Formularz „Zmień kolory”. */
  children: ReactNode;
}) {
  const t = useTranslations("Collection");
  return (
    <section className={styles.panel} aria-labelledby="progress-title">
      <h2 id="progress-title" className={styles.panelTitle}>
        {t("progress")}
        <span className={styles.copies}>{t("copies", { count: progress.copies })}</span>
      </h2>
      <div className={styles.tiles}>
        <Tile label={t("unique")} ratio={progress.unique} missingKey="missingCards" />
        <Tile
          label={t("playsets", { playset })}
          ratio={progress.playsets}
          missingKey="missingPlaysets"
        />
        {progress.myColors && (
          <>
            <Tile
              label={t("colorUnique", { colors: colorsLabel })}
              ratio={progress.myColors.unique}
              missingKey="missingCards"
            />
            <Tile
              label={t("colorPlaysets", { colors: colorsLabel })}
              ratio={progress.myColors.playsets}
              missingKey="missingPlaysets"
            />
          </>
        )}
      </div>

      <div className={styles.more}>
        <details className={styles.details}>
          <summary>
            {progress.myColors ? t("changeColors", { colors: colorsLabel }) : t("chooseColors")}
          </summary>
          {children}
        </details>
        <details className={styles.details}>
          <summary>{t("details")}</summary>
          <div className={styles.detailGrid}>
            <div>
              <h3 className={styles.subTitle}>{t("perSet")}</h3>
              <ul className={styles.rows}>
                {progress.perSet.map((s) => (
                  <li key={s.code}>
                    <span>
                      {setNames.get(s.code)} ({s.code})
                    </span>
                    <span>
                      {t("rowUnique", { owned: s.unique.owned, total: s.unique.total })}
                      {" · "}
                      {t("rowPlaysets", { owned: s.playsets.owned })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className={styles.subTitle}>{t("perRarity")}</h3>
              <ul className={styles.rows}>
                {progress.perRarity.map((r) => (
                  <li key={r.rarity}>
                    <span>{rarityLabel(r.rarity)}</span>
                    <span>
                      {r.unique.owned} / {r.unique.total}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
