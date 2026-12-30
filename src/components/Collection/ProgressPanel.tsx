import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Progress, Ratio } from "@/server/collection/progress";
import styles from "./Collection.module.css";

function Bar({ label, ratio, missingKey }: { label: string; ratio: Ratio; missingKey: string }) {
  const t = useTranslations("Collection");
  const percent = ratio.total === 0 ? 0 : Math.round((ratio.owned / ratio.total) * 100);
  return (
    <div className={styles.bar}>
      <div className={styles.barHead}>
        <span>{label}</span>
        <strong>
          {ratio.owned} / {ratio.total}
        </strong>
      </div>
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
  children: ReactNode;
}) {
  const t = useTranslations("Collection");
  return (
    <section className={styles.panel} aria-labelledby="progress-title">
      <h2 id="progress-title" className={styles.panelTitle}>
        {t("progress")}
        <span className={styles.copies}>{t("copies", { count: progress.copies })}</span>
      </h2>
      <div className={styles.bars}>
        <Bar label={t("unique")} ratio={progress.unique} missingKey="missingCards" />
        <Bar
          label={t("playsets", { playset })}
          ratio={progress.playsets}
          missingKey="missingPlaysets"
        />
      </div>

      <div className={styles.myColors}>
        {progress.myColors ? (
          <>
            <h3 className={styles.subTitle}>{t("myColorsTitle", { colors: colorsLabel })}</h3>
            <div className={styles.bars}>
              <Bar label={t("unique")} ratio={progress.myColors.unique} missingKey="missingCards" />
              <Bar
                label={t("playsets", { playset })}
                ratio={progress.myColors.playsets}
                missingKey="missingPlaysets"
              />
            </div>
          </>
        ) : (
          <p className={styles.hint}>{t("noColors")}</p>
        )}
        {children}
      </div>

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
    </section>
  );
}
