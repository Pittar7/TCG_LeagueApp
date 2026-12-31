import { getTranslations } from "next-intl/server";
import type { OngoingEntry } from "@/server/accounts/rules";
import styles from "./account.module.css";

/** „Kolejną zmianę zrobisz po zakończeniu sezonu: …” (limit raz na sezon, 10.6). */
export async function LockNote({
  entries,
  message,
}: {
  entries: OngoingEntry[];
  message: "AccountProfile.locked" | "AccountGames.locked";
}) {
  const t = await getTranslations();
  const seasons = entries.map((e) => `${e.leagueName}: ${e.seasonName}`).join(", ");
  return <p className={styles.lock}>{t(message, { seasons })}</p>;
}
