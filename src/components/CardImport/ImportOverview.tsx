import { getFormatter, getTranslations } from "next-intl/server";
import type { ImportRecord } from "@/server/card-import/service";
import { ImportDecision } from "./ImportDecision";
import { StatusBadge } from "./StatusBadge";
import styles from "./ImportOverview.module.css";

type Counts = { added: number; changed: number; restored: number; missing: number };

/**
 * Krótkie podsumowanie importu w kafelku „Nowy import”: unikalne karty, wszystkie wersje,
 * dodatki z pełnymi nazwami, ostrzeżenia i decyzja („Importuj do bazy” / „Anuluj”).
 */
export async function ImportOverview({ record }: { record: ImportRecord }) {
  const t = await getTranslations("CardImport");
  const format = await getFormatter();
  const { counts, totals, sets } = record.overview;

  const changesText = (c: Counts) => {
    const parts = (["added", "changed", "restored", "missing"] as const)
      .filter((key) => c[key] > 0)
      .map((key) => t(`changeParts.${key}`, { count: c[key] }));
    return parts.length > 0 ? parts.join(", ") : t("noChanges");
  };

  const setName = new Map((sets ?? []).map((s) => [s.code, s.name]));
  const newSets = record.changes.sets.added.map((s) => `${s.name} (${s.code})`);
  const missingSets = record.changes.sets.missing.map(
    (code) => `${setName.get(code) ?? code} (${code})`,
  );

  return (
    <div className={styles.overview}>
      <div className={styles.top}>
        <h3 className={styles.title}>{t(`previewTitle.${record.status}`)}</h3>
        <StatusBadge status={record.status} />
      </div>
      <p className={styles.meta}>
        {t("meta", {
          date: format.dateTime(record.createdAt, { dateStyle: "medium", timeStyle: "short" }),
          source: record.source,
        })}
      </p>

      <dl className={styles.lines}>
        <div className={styles.line}>
          <dt>{t("kinds.cards")}</dt>
          <dd>
            {totals && <strong className={styles.total}>{totals.cards}</strong>}
            <span>{changesText(counts.cards)}</span>
          </dd>
        </div>
        <div className={styles.line}>
          <dt>{t("kinds.printings")}</dt>
          <dd>
            {totals && <strong className={styles.total}>{totals.printings}</strong>}
            <span>{changesText(counts.printings)}</span>
          </dd>
        </div>
        <div className={styles.line}>
          <dt>{t("kinds.sets")}</dt>
          <dd>
            {sets && sets.length > 0 && (
              <span>{sets.map((s) => `${s.name} (${s.code})`).join(", ")}</span>
            )}
            {newSets.length > 0 && (
              <span className={styles.highlight}>{t("newSets", { sets: newSets.join(", ") })}</span>
            )}
            {missingSets.length > 0 && (
              <span className={styles.highlight}>
                {t("missingSets", { sets: missingSets.join(", ") })}
              </span>
            )}
            {!sets && newSets.length + missingSets.length === 0 && (
              <span>{changesText(counts.sets)}</span>
            )}
          </dd>
        </div>
        {record.overview.skipped && (
          <div className={styles.line}>
            <dt>{t("skippedLabel")}</dt>
            <dd>
              <span>
                {t("skippedText", {
                  sets: record.overview.skipped.sets.map((s) => `${s.name} (${s.code})`).join(", "),
                  printings: record.overview.skipped.printings,
                })}
              </span>
            </dd>
          </div>
        )}
      </dl>

      {record.warnings.length > 0 && (
        <div className={styles.warnings} role="note">
          <p className={styles.warningsTitle}>{t("warnings")}</p>
          <ul>
            {record.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {record.status === "preview" && <ImportDecision importId={record.id} />}
    </div>
  );
}
