import { getTranslations } from "next-intl/server";
import { testAccountsEnabled } from "@/server/auth/current-user";
import styles from "./NoAccess.module.css";

/** Komunikat „Brak dostępu”. W trybie deweloperskim z podpowiedzią o przełączniku kont testowych. */
export async function NoAccess() {
  const t = await getTranslations("Access");
  return (
    <div className={styles.box} role="status">
      <p className={styles.title}>{t("noAccess")}</p>
      <p>{testAccountsEnabled() ? t("testHint") : t("signInLater")}</p>
    </div>
  );
}
