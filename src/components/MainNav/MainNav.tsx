"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { isActivePath, navItemsFor } from "@/config/navigation";
import styles from "./MainNav.module.css";

/**
 * Zakładki w górnym pasku. Widoczne od 64rem, na mniejszych ekranach jest MobileMenu.
 * Adres strony (usePathname) jest znany dopiero przy wyświetleniu, więc AppHeader
 * owija MainNav w Suspense, a do tego czasu pokazuje MainNavLinks bez aktywnej zakładki
 * i bez Panelu (uprawnienia też są znane dopiero przy wyświetleniu).
 */
export function MainNav({ showAdmin, adminCount }: { showAdmin: boolean; adminCount: number }) {
  return <MainNavLinks pathname={usePathname()} showAdmin={showAdmin} adminCount={adminCount} />;
}

export function MainNavLinks({
  pathname,
  showAdmin = false,
  adminCount = 0,
}: {
  pathname: string | null;
  /** Zakładka Panel: tylko dla osób z rolą admina. */
  showAdmin?: boolean;
  /** Liczba spraw do załatwienia w Panelu (znaczek przy zakładce). */
  adminCount?: number;
}) {
  const t = useTranslations("Nav");

  return (
    <nav className={styles.nav} aria-label={t("mainNav")}>
      <ul className={styles.list}>
        {navItemsFor(showAdmin).map((item) => {
          const active = pathname !== null && isActivePath(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                className={styles.link}
                aria-current={active ? "page" : undefined}
              >
                {t(item.key)}
                {item.key === "admin" && adminCount > 0 && (
                  <span
                    className={styles.count}
                    aria-label={t("adminTasks", { count: adminCount })}
                  >
                    {adminCount > 99 ? "99+" : adminCount}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
