"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/Button/Button";
import {
  installState,
  promptInstall,
  subscribeInstall,
  type InstallState,
} from "@/lib/install-prompt";
import styles from "./InstallApp.module.css";

const HIDE_KEY = "installHint";

function readHidden() {
  try {
    return localStorage.getItem(HIDE_KEY) === "off";
  } catch {
    return false;
  }
}

// Ukrycie kafelka zapisujemy w przeglądarce i powiadamiamy komponent o zmianie
const hideListeners = new Set<() => void>();
function hideCard() {
  try {
    localStorage.setItem(HIDE_KEY, "off");
  } catch {
    // Przeglądarka blokuje zapis: kafelek zniknie do odświeżenia strony
  }
  hidden = true;
  hideListeners.forEach((l) => l());
}
let hidden: boolean | null = null;

/**
 * „Dodaj do ekranu głównego” (12.65).
 * - card: kafelek na stronie startowej z „Nie pokazuj więcej”; znika po instalacji.
 * - settings: stałe miejsce w Konto → Wygląd, z informacją także wtedy, gdy instalacja nie jest
 *   możliwa w tej przeglądarce.
 * Android i komputer (Chrome, Edge): przycisk otwiera systemowe okno. iPhone: trzy kroki.
 */
export function InstallApp({ variant }: { variant: "card" | "settings" }) {
  const t = useTranslations("InstallApp");
  const state = useSyncExternalStore<InstallState | null>(
    subscribeInstall,
    installState,
    () => null,
  );
  const isHidden = useSyncExternalStore(
    (l) => {
      hideListeners.add(l);
      return () => hideListeners.delete(l);
    },
    () => (hidden ??= readHidden()),
    () => true,
  );

  if (state === null) return null;
  if (variant === "card" && (isHidden || state === "installed" || state === "unsupported")) {
    return null;
  }

  return (
    <section
      className={variant === "card" ? styles.card : styles.settings}
      aria-labelledby={`install-${variant}`}
    >
      <h2 id={`install-${variant}`} className={styles.title}>
        {t("title")}
      </h2>
      {state === "installed" && <p>{t("installed")}</p>}
      {state === "prompt" && (
        <>
          <p className={styles.lead}>{t("lead")}</p>
          <div className={styles.actions}>
            <Button type="button" onClick={() => void promptInstall()}>
              {t("install")}
            </Button>
          </div>
        </>
      )}
      {state === "ios" && (
        <>
          <p className={styles.lead}>{t("lead")}</p>
          <ol className={styles.steps}>
            <li>{t("iosStep1")}</li>
            <li>{t("iosStep2")}</li>
            <li>{t("iosStep3")}</li>
          </ol>
        </>
      )}
      {state === "unsupported" && <p className={styles.lead}>{t("unsupported")}</p>}
      {variant === "card" && (
        <button type="button" className={styles.hide} onClick={hideCard}>
          {t("hide")}
        </button>
      )}
    </section>
  );
}
