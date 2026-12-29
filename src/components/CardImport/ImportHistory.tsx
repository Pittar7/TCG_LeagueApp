import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ImportSummary } from "@/server/card-import/diff";
import { StatusBadge, type ImportStatus } from "./StatusBadge";
import styles from "./ImportHistory.module.css";

type HistoryItem = {
  id: string;
  status: ImportStatus;
  source: string;
  summary: unknown;
  createdAt: Date;
};

/** Ostatnie importy. Każdy wiersz prowadzi do szczegółów. */
export async function ImportHistory({
  items,
  currentId,
}: {
  items: HistoryItem[];
  currentId?: string;
}) {
  const t = await getTranslations("CardImport");
  const format = await getFormatter();

  return (
    <section className={styles.history} aria-labelledby="import-history">
      <h2 id="import-history">{t("historyTitle")}</h2>
      {items.length === 0 ? (
        <p className={styles.empty}>{t("historyEmpty")}</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const cards = (item.summary as ImportSummary).cards;
            return (
              <li key={item.id}>
                <Link
                  href={`/admin/cards/import?id=${item.id}`}
                  className={styles.row}
                  aria-current={item.id === currentId ? "true" : undefined}
                >
                  <span className={styles.date}>
                    {format.dateTime(item.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                  <StatusBadge status={item.status} />
                  <span className={styles.counts}>
                    {t("historyCounts", {
                      added: cards.added,
                      changed: cards.changed + cards.restored,
                      missing: cards.missing,
                    })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
