import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HOME_HREF, navItemsFor } from "@/config/navigation";
import styles from "./AppFooter.module.css";

/*
 * Stopka: linki do regulaminu i polityki prywatności (stały link na każdym ekranie)
 * oraz zapasowa lista sekcji, która działa także bez JavaScriptu.
 */
export async function AppFooter() {
  const t = await getTranslations("Footer");
  const nav = await getTranslations("Nav");

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <nav aria-label={t("sections")}>
          <ul className={styles.list}>
            <li>
              <Link href={HOME_HREF} className={styles.link}>
                {nav("home")}
              </Link>
            </li>
            {navItemsFor(false).map((item) => (
              <li key={item.key}>
                <Link href={item.href} className={styles.link}>
                  {nav(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <ul className={styles.list}>
          <li>
            <Link href="/terms" className={styles.link}>
              {t("terms")}
            </Link>
          </li>
          <li>
            <Link href="/privacy" className={styles.link}>
              {t("privacy")}
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
