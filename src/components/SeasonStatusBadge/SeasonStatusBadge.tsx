import { useTranslations } from "next-intl";
import type { SeasonStatus } from "@/server/seasons/rules";
import styles from "./SeasonStatusBadge.module.css";

/** Status sezonu: kolor i zawsze napis (sam kolor nie wystarcza). */
export function SeasonStatusBadge({ status }: { status: SeasonStatus }) {
  const t = useTranslations("Seasons.statuses");
  return <span className={`${styles.badge} ${styles[status]}`}>{t(status)}</span>;
}
