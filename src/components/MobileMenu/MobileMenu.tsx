"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type PointerEvent, type MouseEvent } from "react";
import { HOME_HREF, isActivePath, navItemsFor } from "@/config/navigation";
import styles from "./MobileMenu.module.css";

// Ile pikseli w lewo trzeba przesunąć palcem, żeby zamknąć menu.
const SWIPE_CLOSE_DISTANCE = 60;

type Props = {
  /** Liczba nieprzeczytanych wiadomości. Znaczek widać na przycisku menu, gdy menu jest schowane. */
  unreadCount?: number;
  /** Pozycja Panel: tylko dla osób z rolą admina. */
  showAdmin?: boolean;
  /** Liczba spraw do załatwienia w Panelu (znaczek przy pozycji Panel). */
  adminCount?: number;
};

/*
 * Menu wysuwane z lewej na ekranach węższych niż 64rem.
 * Natywny <dialog> otwierany przez showModal() sam trzyma fokus w środku,
 * blokuje resztę strony dla klawiatury i czytników ekranu oraz zamyka się klawiszem Escape.
 * Dokładamy: zamykanie stuknięciem obok, przesunięciem palcem w lewo i po wybraniu zakładki.
 */
export function MobileMenu(props: Props) {
  return <MobileMenuView {...props} pathname={usePathname()} />;
}

/** Wersja bez hooka: do Suspense, zanim adres strony jest znany (bez zaznaczonej zakładki). */
export function MobileMenuView({
  unreadCount = 0,
  showAdmin = false,
  adminCount = 0,
  pathname,
}: Props & { pathname: string | null }) {
  const t = useTranslations("Nav");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const swipeStartX = useRef<number | null>(null);

  // Zmiana strony zamyka menu.
  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  function open() {
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  // Kliknięcie w tło: zdarzenie trafia w sam <dialog>, a nie w panel w środku.
  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) close();
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    swipeStartX.current = event.clientX;
  }

  function resetSwipe() {
    swipeStartX.current = null;
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (swipeStartX.current === null) return;
    const distance = swipeStartX.current - event.clientX;
    swipeStartX.current = null;
    if (distance > SWIPE_CLOSE_DISTANCE) close();
  }

  return (
    <>
      <button
        type="button"
        className={styles.menuButton}
        onClick={open}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? t("openMenuUnread", { count: unreadCount }) : t("openMenu")}
      >
        <MenuIcon />
        {unreadCount > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        className={styles.drawer}
        aria-label={t("menu")}
        onClick={handleDialogClick}
      >
        <div
          className={styles.panel}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={resetSwipe}
        >
          <div className={styles.top}>
            <span className={styles.title}>{t("menu")}</span>
            <button
              type="button"
              className={styles.closeButton}
              onClick={close}
              aria-label={t("closeMenu")}
            >
              <CloseIcon />
            </button>
          </div>

          <nav aria-label={t("mainNav")}>
            <ul className={`${styles.list} ${styles.homeList}`}>
              <li>
                <Link
                  href={HOME_HREF}
                  className={styles.link}
                  aria-current={pathname === HOME_HREF ? "page" : undefined}
                  onClick={close}
                >
                  {t("home")}
                </Link>
              </li>
            </ul>
            <ul className={styles.list}>
              {navItemsFor(showAdmin).map((item) => {
                const active = pathname !== null && isActivePath(pathname, item.href);
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className={styles.link}
                      aria-current={active ? "page" : undefined}
                      onClick={close}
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
        </div>
      </dialog>
    </>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" className={styles.icon}>
      <path d="M4 6.5h16M4 12h16M4 17.5h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" className={styles.icon}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
