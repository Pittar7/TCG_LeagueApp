"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { NAV_ITEMS, isActivePath } from "@/config/navigation";
import styles from "./MainNav.module.css";

/** Zakładki w górnym pasku. Widoczne od 64rem, na mniejszych ekranach jest MobileMenu. */
export function MainNav() {
  const t = useTranslations("Nav");
  const pathname = usePathname();

  return (
    <nav className={styles.nav} aria-label={t("mainNav")}>
      <ul className={styles.list}>
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                className={styles.link}
                aria-current={active ? "page" : undefined}
              >
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
