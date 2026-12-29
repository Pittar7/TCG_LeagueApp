import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import type { CatalogCard, CatalogPrinting } from "@/games/types";
import type { EntityChange, EntityDiff } from "@/server/card-import/diff";
import type { ImportRecord } from "@/server/card-import/service";
import { CardPreviewButton } from "./CardPreviewButton";
import { formatValue, type ValueLabels } from "./formatValue";
import { parsePrintingKey, printingLabel, type PrintingLabels } from "./printingLabel";
import styles from "./ImportDetails.module.css";

type Props = {
  record: ImportRecord;
  gameSlug: string;
  /** Domyślna grafika po nazwie karty, do okna podglądu. */
  images: Record<string, string>;
  /** Nazwy dodatków po kodzie (z importu i z bazy). */
  setNames: Record<string, string>;
  /** Pola z poprawką admina, po nazwie karty (np. "cost", "attributes.attack"). */
  corrections: Record<string, string[]>;
};

/**
 * Szczegóły importu: unikalne karty i wszystkie wersje kart, od 64rem obok siebie.
 * Wersje są pogrupowane pod kartą i opisane czytelnie, żeby było widać, że to różne
 * wydania (dodatek, numer, wykończenie), a nie zdublowane karty.
 */
export async function ImportDetails({ record, gameSlug, images, setNames, corrections }: Props) {
  const t = await getTranslations("CardImport");
  const g = await getTranslations("Games");
  const labels: ValueLabels = { yes: t("yes"), no: t("no"), empty: t("empty") };
  // Nazwy pól: najpierw nazwy z gry (np. „Supply Cost”), potem ogólne nazwy pól importu.
  const fieldLabel = (field: string) => {
    const gameKey = `${gameSlug}.fields.${field}` as "eoa.fields.cost";
    if (field !== "attributes" && g.has(gameKey)) return g(gameKey);
    return t.has(`fields.${field}`) ? t(`fields.${field}` as "fields.name") : field;
  };
  const gameLabel = (kind: string, value: string) => {
    const key = `${gameSlug}.${kind}.${value}` as "eoa.finishes.foil";
    return g.has(key) ? g(key) : value;
  };
  const printingLabels: PrintingLabels = {
    setName: (code) => setNames[code] ?? code,
    finish: (v) => gameLabel("finishes", v),
    variant: (v) => gameLabel("variants", v),
  };
  const describePrinting = (p: CatalogPrinting) => printingLabel(p, printingLabels);

  const { cards, printings } = record.changes;
  const codes = Object.keys(setNames).join(", ");

  // Wersje każdej karty z tego importu, do okna podglądu.
  const versionsOf = new Map<string, string[]>();
  for (const p of [...printings.added, ...printings.changed.map((c) => c.after)]) {
    versionsOf.set(p.cardName, [...(versionsOf.get(p.cardName) ?? []), describePrinting(p)]);
  }

  const preview = (card: CatalogCard, text: string) => (
    <CardPreviewButton
      card={card}
      imageUrl={images[card.name] ?? null}
      gameSlug={gameSlug}
      versions={versionsOf.get(card.name) ?? []}
    >
      {text}
    </CardPreviewButton>
  );

  // Czy zmienione pole ma poprawkę admina. Zmiana w „attributes” dotyczy poprawek cech gry.
  const correctedNote = (cardName: string | undefined, field: string) => {
    const fields = cardName ? (corrections[cardName] ?? []) : [];
    const hit =
      field === "attributes"
        ? fields.filter((f) => f.startsWith("attributes."))
        : fields.filter((f) => f === field);
    return hit.length > 0
      ? t("correctionApplies", { fields: hit.map((f) => fieldLabel(f)).join(", ") })
      : null;
  };

  const renderFields = (change: EntityChange<unknown>, cardName?: string) =>
    change.changes.length > 0 && (
      <ul className={styles.fields}>
        {change.changes.map((f) => (
          <li key={f.field}>
            <span className={styles.field}>{fieldLabel(f.field)}:</span>{" "}
            <del className={styles.before}>{formatValue(f.before, labels)}</del>
            <span aria-hidden="true"> → </span>
            <span className="sr-only"> {t("becomes")} </span>
            <ins className={styles.after}>{formatValue(f.after, labels)}</ins>
            {correctedNote(cardName, f.field) && (
              <span className={styles.correction}> · {correctedNote(cardName, f.field)}</span>
            )}
          </li>
        ))}
      </ul>
    );

  const hasAny = (d: EntityDiff<unknown>) =>
    d.added.length + d.changed.length + d.missing.length > 0;

  return (
    <div className={styles.columns}>
      {hasAny(cards) && (
        <section className={styles.column} aria-labelledby="import-cards">
          <h3 id="import-cards" className={styles.columnTitle}>
            {t("kinds.cards")} <span className={styles.codes}>· {codes}</span>
          </h3>
          <Section title={t("lists.added", { count: cards.added.length })}>
            {cards.added.map((c) => (
              <li key={c.name}>
                {preview(
                  c,
                  `${c.name} · ${gameLabel("cardTypes", c.cardType)} · ${c.colors.join("/")}`,
                )}
              </li>
            ))}
          </Section>
          <Section
            title={t("lists.changed", {
              count: cards.changed.filter((c) => c.changes.length > 0).length,
            })}
          >
            {cards.changed
              .filter((c) => c.changes.length > 0)
              .map((c) => (
                <li key={c.key}>
                  <span className={styles.itemName}>{preview(c.after, c.key)}</span>
                  {renderFields(c, c.key)}
                </li>
              ))}
          </Section>
          <Section
            title={t("lists.restored", { count: cards.changed.filter((c) => c.restored).length })}
          >
            {cards.changed
              .filter((c) => c.restored)
              .map((c) => (
                <li key={c.key}>{preview(c.after, c.key)}</li>
              ))}
          </Section>
          <Section title={t("lists.missing", { count: cards.missing.length })}>
            {cards.missing.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </Section>
        </section>
      )}

      {hasAny(printings) && (
        <section className={styles.column} aria-labelledby="import-printings">
          <h3 id="import-printings" className={styles.columnTitle}>
            {t("kinds.printings")} <span className={styles.codes}>· {codes}</span>
          </h3>
          <Section title={t("lists.added", { count: printings.added.length })}>
            {[...Map.groupBy(printings.added, (p) => p.cardName)].map(([name, list]) => (
              <li key={name}>
                <span className={styles.itemName}>
                  {name}{" "}
                  <span className={styles.count}>· {t("versions", { count: list.length })}</span>
                </span>
                <ul className={styles.versions}>
                  {list.map((p) => (
                    <li key={p.key}>{describePrinting(p)}</li>
                  ))}
                </ul>
              </li>
            ))}
          </Section>
          <Section
            title={t("lists.changed", {
              count: printings.changed.filter((c) => c.changes.length > 0).length,
            })}
          >
            {printings.changed
              .filter((c) => c.changes.length > 0)
              .map((c) => (
                <li key={c.key}>
                  <span className={styles.itemName}>
                    {c.after.cardName} · {describePrinting(c.after)}
                  </span>
                  {renderFields(c)}
                </li>
              ))}
          </Section>
          <Section
            title={t("lists.restored", {
              count: printings.changed.filter((c) => c.restored).length,
            })}
          >
            {printings.changed
              .filter((c) => c.restored)
              .map((c) => (
                <li key={c.key}>
                  {c.after.cardName} · {describePrinting(c.after)}
                </li>
              ))}
          </Section>
          <Section title={t("lists.missing", { count: printings.missing.length })}>
            {printings.missing.map((key) => (
              <li key={key}>{printingLabel(parsePrintingKey(key), printingLabels)}</li>
            ))}
          </Section>
        </section>
      )}
    </div>
  );
}

/** Rozwijana lista. Pusta się nie pokazuje. */
function Section({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <details className={styles.details}>
      <summary>{title}</summary>
      <ul className={styles.list}>{children}</ul>
    </details>
  );
}
