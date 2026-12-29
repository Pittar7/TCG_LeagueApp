import { getTranslations } from "next-intl/server";
import styles from "./StatusBadge.module.css";

export type ImportStatus = "preview" | "applied" | "cancelled";

/** Stan importu: napis z obramowaniem w kolorze, nie sam kolor. */
export async function StatusBadge({ status }: { status: ImportStatus }) {
  const t = await getTranslations("CardImport.status");
  return <span className={`${styles.badge} ${styles[status]}`}>{t(status)}</span>;
}
