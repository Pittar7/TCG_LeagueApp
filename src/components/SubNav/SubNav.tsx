"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CARDS_NAV_ITEMS, isActivePath } from "@/config/navigation";
import styles from "./SubNav.module.css";

/** Podzakładki sekcji Karty. Na wąskim ekranie przewijane w poziomie. */
export function CardsSubNav() {
  return <CardsSubNavLinks pathname={usePathname()} />;
}

/** Wersja bez hooka: do Suspense, zanim adres strony jest znany. */
export function CardsSubNavLinks({ pathname }: { pathname: string | null }) {
  const t = useTranslations("CardsNav");

  return (
    <nav className={styles.nav} aria-label={t("label")}>
      <ul className={styles.list}>
        {CARDS_NAV_ITEMS.map((item) => {
          const active = pathname !== null && isActivePath(pathname, item.href);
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
