import { getTranslations } from "next-intl/server";
import styles from "./NoScriptNotice.module.css";

/** Pasek widoczny tylko przy wyłączonym JavaScripcie. */
export async function NoScriptNotice() {
  const t = await getTranslations("NoScript");

  return (
    <noscript>
      <p className={styles.notice} role="alert">
        {t("message")}
      </p>
    </noscript>
  );
}
