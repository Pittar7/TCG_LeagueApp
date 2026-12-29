import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { NAV_ITEMS } from "@/config/navigation";
import styles from "./QuickLinks.module.css";

/** Kafelki szybkiego przejścia do sekcji, na stronie startowej. Cały kafelek jest linkiem. */
export async function QuickLinks() {
  const nav = await getTranslations("Nav");
  const t = await getTranslations("QuickLinks");

  return (
    <ul className={styles.grid}>
      {NAV_ITEMS.map((item) => (
        <li key={item.key}>
          <Link href={item.href} className={styles.tile}>
            <span className={styles.title}>{nav(item.key)}</span>
            <span className={styles.text}>{t(item.key)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
