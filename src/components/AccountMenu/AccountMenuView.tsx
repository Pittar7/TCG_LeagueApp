"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { logoutAction, logoutDeviceAction, switchAccountAction } from "@/app/account/actions";
import styles from "./AccountMenu.module.css";

export type MenuAccount = { slot: number; nickname: string };

/**
 * Przycisk konta i menu z listą kont (12.63).
 * Telefon: sam okrągły przycisk z inicjałem; menu prawie na całą szerokość ekranu.
 * Komputer (od 64rem): inicjał i nick; menu rozwijane pod przyciskiem.
 * Escape, kliknięcie obok i wybór pozycji zamykają menu.
 */
export function AccountMenuView({
  current,
  others,
  canAdd,
  canLogout,
  canLogoutDevice,
}: {
  current: { nickname: string; detail: string } | null;
  others: MenuAccount[];
  canAdd: boolean;
  canLogout: boolean;
  canLogoutDevice: boolean;
}) {
  const t = useTranslations("AccountMenu");
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // Gość bez innych kont na urządzeniu: zwykły link do logowania
  if (!current && others.length === 0) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} className={styles.login}>
        {t("signIn")}
      </Link>
    );
  }

  const initial = (current?.nickname ?? "?").trim().charAt(0).toUpperCase();
  const close = () => setOpen(false);

  return (
    <div ref={root} className={styles.root}>
      <button
        ref={button}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={current ? t("openFor", { nickname: current.nickname }) : t("open")}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={styles.avatar} aria-hidden="true">
          {initial}
        </span>
        {current && <span className={styles.name}>{current.nickname}</span>}
      </button>

      <div id={menuId} className={styles.menu} hidden={!open}>
        {current ? (
          <div className={styles.current}>
            <span className={styles.avatarLarge} aria-hidden="true">
              {initial}
            </span>
            <div>
              <p className={styles.currentName}>{current.nickname}</p>
              {current.detail && <p className={styles.detail}>{current.detail}</p>}
            </div>
          </div>
        ) : (
          <p className={styles.detail}>{t("signedOut")}</p>
        )}

        {others.length > 0 && (
          <div className={styles.section}>
            <p className={styles.heading}>{t("switchTo")}</p>
            <ul className={styles.list}>
              {others.map((a) => (
                <li key={a.slot}>
                  <form action={switchAccountAction}>
                    <input type="hidden" name="slot" value={a.slot} />
                    <input type="hidden" name="next" value={pathname} />
                    <button type="submit" className={styles.item}>
                      <span className={styles.avatar} aria-hidden="true">
                        {a.nickname.charAt(0).toUpperCase()}
                      </span>
                      <span>{a.nickname}</span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.section}>
          {canAdd && (
            <Link
              href={`/login?add=1&next=${encodeURIComponent(pathname)}`}
              className={styles.item}
              onClick={close}
            >
              {t("add")}
            </Link>
          )}
          {!current && (
            <Link
              href={`/login?next=${encodeURIComponent(pathname)}`}
              className={styles.item}
              onClick={close}
            >
              {t("signIn")}
            </Link>
          )}
          <Link href="/account" className={styles.item} onClick={close}>
            {t("account")}
          </Link>
        </div>

        {(canLogout || canLogoutDevice) && (
          <div className={styles.section}>
            {canLogout && (
              <form action={logoutAction}>
                <button type="submit" className={styles.item}>
                  {t("logout")}
                </button>
              </form>
            )}
            {canLogoutDevice && (
              <form action={logoutDeviceAction}>
                <button type="submit" className={styles.item}>
                  {t("logoutDevice")}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
