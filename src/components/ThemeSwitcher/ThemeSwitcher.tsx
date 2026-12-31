"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { saveAppearanceAction } from "@/app/account/settings-actions";
import { readLocalAppearance } from "@/lib/appearance";
import styles from "./ThemeSwitcher.module.css";

type Theme = "light" | "dark";

/*
 * Wybrany motyw zapisujemy w przeglądarce (localStorage), a skrypt w layout.tsx
 * stosuje go przed pierwszym wyświetleniem strony. Zalogowany ma zmianę zapisaną
 * także przy koncie (persist), żeby działała na każdym urządzeniu (12.8).
 */

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-contrast"],
  });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function contrastIsOn() {
  return document.documentElement.dataset.contrast === "more";
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Przeglądarka może blokować zapis, np. w trybie prywatnym. Zmiana działa do odświeżenia strony.
  }
}

export function ThemeSwitcher({ persist = false }: { persist?: boolean }) {
  const t = useTranslations("ThemeSwitcher");
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "light" as Theme);
  const contrast = useSyncExternalStore(subscribe, contrastIsOn, () => false);

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    save("theme", next);
    if (persist) void saveAppearanceAction(readLocalAppearance()).catch(() => undefined);
  }

  function toggleContrast() {
    const next = contrast ? "normal" : "more";
    document.documentElement.dataset.contrast = next;
    save("contrast", next);
    if (persist) void saveAppearanceAction(readLocalAppearance()).catch(() => undefined);
  }

  return (
    <div className={styles.switcher}>
      <button
        type="button"
        className={styles.iconButton}
        onClick={toggleTheme}
        aria-label={theme === "dark" ? t("toLight") : t("toDark")}
        title={theme === "dark" ? t("toLight") : t("toDark")}
      >
        {theme === "dark" ? <SunIcon /> : <MoonIcon />}
      </button>
      <button
        type="button"
        className={styles.iconButton}
        onClick={toggleContrast}
        aria-pressed={contrast}
        aria-label={t("contrast")}
        title={t("contrast")}
      >
        <ContrastIcon />
      </button>
    </div>
  );
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={styles.icon}>
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={styles.icon}>
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

function ContrastIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={styles.icon}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a9 9 0 0 1 0 18Z" className={styles.filled} />
    </svg>
  );
}
