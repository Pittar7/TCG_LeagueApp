"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { ACCOUNT_NAV_ITEMS, CARDS_NAV_ITEMS, isActivePath } from "@/config/navigation";
import styles from "./SubNav.module.css";

type Item = { key: string; href: string; exact?: boolean };

/** Podzakładki sekcji Karty. Na wąskim ekranie przewijane w poziomie. */
export function CardsSubNav() {
  return <CardsSubNavLinks pathname={usePathname()} />;
}

/** Wersja bez hooka: do Suspense, zanim adres strony jest znany. */
export function CardsSubNavLinks({ pathname }: { pathname: string | null }) {
  return <SubNavLinks items={CARDS_NAV_ITEMS} namespace="CardsNav" pathname={pathname} />;
}

/** Podzakładki Konta: Profil, Moje gry, Wygląd, Bezpieczeństwo. */
export function AccountSubNav() {
  return <AccountSubNavLinks pathname={usePathname()} />;
}

export function AccountSubNavLinks({ pathname }: { pathname: string | null }) {
  return <SubNavLinks items={ACCOUNT_NAV_ITEMS} namespace="AccountNav" pathname={pathname} />;
}

function SubNavLinks({
  items,
  namespace,
  pathname,
}: {
  items: readonly Item[];
  namespace: "CardsNav" | "AccountNav";
  pathname: string | null;
}) {
  const t = useTranslations(namespace);

  return (
    <nav className={styles.nav} aria-label={t("label")}>
      <ul className={styles.list}>
        {items.map((item) => {
          const active =
            pathname !== null &&
            (item.exact ? pathname === item.href : isActivePath(pathname, item.href));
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
