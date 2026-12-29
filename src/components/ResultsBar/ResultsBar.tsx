import Link from "next/link";
import { useTranslations } from "next-intl";
import styles from "./ResultsBar.module.css";

type Props = {
  count: number;
  view: "grid" | "table";
  /** Adresy tej samej listy w obu widokach, z zachowaniem filtrów. */
  gridHref: string;
  tableHref: string;
};

/** Pasek nad wynikami: liczba kart i przełącznik siatka / tabela (zwykłe linki). */
export function ResultsBar({ count, view, gridHref, tableHref }: Props) {
  const t = useTranslations("CardDatabase");

  return (
    <div className={styles.bar}>
      <p className={styles.count} role="status">
        {t("found", { count })}
      </p>
      <nav aria-label={t("viewLabel")} className={styles.views}>
        <Link
          href={gridHref}
          className={styles.view}
          aria-current={view === "grid" ? "page" : undefined}
          scroll={false}
        >
          {t("viewGrid")}
        </Link>
        <Link
          href={tableHref}
          className={styles.view}
          aria-current={view === "table" ? "page" : undefined}
          scroll={false}
        >
          {t("viewTable")}
        </Link>
      </nav>
    </div>
  );
}
