import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import type { CatalogCard, CatalogPrinting, CatalogSet } from "@/games/types";
import type { EntityChange, EntityDiff, ImportSummary } from "@/server/card-import/diff";
import type { ImportRecord } from "@/server/card-import/service";
import { CardPreviewButton } from "./CardPreviewButton";
import { formatValue, type ValueLabels } from "./formatValue";
import { ImportDecision } from "./ImportDecision";
import { StatusBadge } from "./StatusBadge";
import styles from "./ImportPreview.module.css";

type Kind = keyof ImportSummary;
const KINDS: readonly Kind[] = ["cards", "printings", "sets"];

/** Podgląd albo wynik importu: liczby, ostrzeżenia, decyzja i rozwijane listy zmian. */
type Props = {
  record: ImportRecord;
  gameSlug: string;
  /** Domyślna grafika po nazwie karty, do okna podglądu. */
  images: Record<string, string>;
};

export async function ImportPreview({ record, gameSlug, images }: Props) {
  const t = await getTranslations("CardImport");
  const format = await getFormatter();
  const labels: ValueLabels = { yes: t("yes"), no: t("no"), empty: t("empty") };
  const fieldLabel = (field: string) =>
    t.has(`fields.${field}`) ? t(`fields.${field}` as "fields.name") : field;

  const { changes, summary } = record;

  return (
    <section className={styles.preview} aria-labelledby="import-preview">
      <div className={styles.top}>
        <h2 id="import-preview">{t(`previewTitle.${record.status}`)}</h2>
        <StatusBadge status={record.status} />
      </div>
      <p className={styles.meta}>
        {t("meta", {
          date: format.dateTime(record.createdAt, { dateStyle: "medium", timeStyle: "short" }),
          source: record.source,
        })}
      </p>

      <ul className={styles.summary}>
        {KINDS.map((kind) => (
          <li key={kind} className={styles.summaryBox}>
            <h3 className={styles.summaryTitle}>{t(`kinds.${kind}`)}</h3>
            <dl className={styles.counts}>
              {(["added", "changed", "restored", "missing"] as const).map((key) => (
                <div
                  key={key}
                  className={summary[kind][key] > 0 ? styles.countActive : styles.count}
                >
                  <dt>{t(`counts.${key}`)}</dt>
                  <dd>{summary[kind][key]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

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

      <DiffSections
        title={t("kinds.cards")}
        diff={changes.cards}
        describe={(c: CatalogCard) =>
          `${c.name} · ${c.cardType} · ${c.colors.join("/")} · ${c.rarity}`
        }
        renderItem={(c: CatalogCard, text: string) => (
          <CardPreviewButton card={c} imageUrl={images[c.name] ?? null} gameSlug={gameSlug}>
            {text}
          </CardPreviewButton>
        )}
        t={t}
        labels={labels}
        fieldLabel={fieldLabel}
      />
      <DiffSections
        title={t("kinds.printings")}
        diff={changes.printings}
        describe={(p: CatalogPrinting) => `${p.cardName} · ${p.key}`}
        t={t}
        labels={labels}
        fieldLabel={fieldLabel}
      />
      <DiffSections
        title={t("kinds.sets")}
        diff={changes.sets}
        describe={(s: CatalogSet) => `${s.code} · ${s.name}`}
        t={t}
        labels={labels}
        fieldLabel={fieldLabel}
      />
    </section>
  );
}

type Translate = Awaited<ReturnType<typeof getTranslations<"CardImport">>>;

function DiffSections<T>({
  title,
  diff,
  describe,
  renderItem,
  t,
  labels,
  fieldLabel,
}: {
  title: string;
  diff: EntityDiff<T>;
  describe: (item: T) => string;
  /** Zamiast samego tekstu, np. przycisk podglądu karty. */
  renderItem?: (item: T, text: string) => ReactNode;
  t: Translate;
  labels: ValueLabels;
  fieldLabel: (field: string) => string;
}) {
  const changed = diff.changed.filter((c) => c.changes.length > 0);
  const restored = diff.changed.filter((c) => c.restored);
  if (diff.added.length + changed.length + restored.length + diff.missing.length === 0) return null;

  return (
    <div className={styles.group}>
      <h3>{title}</h3>
      <List
        title={t("lists.added", { count: diff.added.length })}
        items={diff.added.map((item) => {
          const text = describe(item);
          return { key: text, node: renderItem ? renderItem(item, text) : text };
        })}
      />
      {changed.length > 0 && (
        <details className={styles.details}>
          <summary>{t("lists.changed", { count: changed.length })}</summary>
          <ul className={styles.list}>
            {changed.map((change: EntityChange<T>) => (
              <li key={change.key}>
                <span className={styles.itemName}>
                  {renderItem ? renderItem(change.after, change.key) : change.key}
                </span>
                <ul className={styles.fields}>
                  {change.changes.map((f) => (
                    <li key={f.field}>
                      <span className={styles.field}>{fieldLabel(f.field)}:</span>{" "}
                      <del className={styles.before}>{formatValue(f.before, labels)}</del>
                      <span aria-hidden="true"> → </span>
                      <span className="sr-only"> {t("becomes")} </span>
                      <ins className={styles.after}>{formatValue(f.after, labels)}</ins>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      )}
      <List
        title={t("lists.restored", { count: restored.length })}
        items={restored.map((c) => ({
          key: c.key,
          node: renderItem ? renderItem(c.after, c.key) : c.key,
        }))}
      />
      <List
        title={t("lists.missing", { count: diff.missing.length })}
        items={diff.missing.map((key) => ({ key, node: key }))}
      />
    </div>
  );
}

function List({ title, items }: { title: string; items: { key: string; node: ReactNode }[] }) {
  if (items.length === 0) return null;
  return (
    <details className={styles.details}>
      <summary>{title}</summary>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.key}>{item.node}</li>
        ))}
      </ul>
    </details>
  );
}
