import { getTranslations } from "next-intl/server";
import { ThemeSwitcher } from "@/components/ThemeSwitcher/ThemeSwitcher";
import styles from "./AppHeader.module.css";

/** Górny pasek. Menu (na telefonie wysuwane z boku) dojdzie razem z pierwszymi ekranami. */
export async function AppHeader() {
  const t = await getTranslations("App");

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <span className={styles.brand}>{t("name")}</span>
        <ThemeSwitcher />
      </div>
    </header>
  );
}
