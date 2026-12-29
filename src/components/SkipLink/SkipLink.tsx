import { getTranslations } from "next-intl/server";
import styles from "./SkipLink.module.css";

/** Link „Przejdź do treści”: niewidoczny, dopóki nie trafi na niego fokus klawiatury. */
export async function SkipLink() {
  const t = await getTranslations("SkipLink");

  return (
    <a href="#main-content" className={styles.link}>
      {t("label")}
    </a>
  );
}
