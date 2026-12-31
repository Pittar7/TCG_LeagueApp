"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { QrSvg } from "@/components/Qr/QrSvg";
import styles from "./BoosterQr.module.css";

/** Adres strony w przeglądarce (na serwerze pusty: kod QR pojawia się po wczytaniu). */
export function useOrigin() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}

/**
 * Kod QR dla świadka: prowadzi prosto do strony boostera. Rysowany jako SVG z kwadratów,
 * zawsze czarny na białym (także w ciemnym motywie), żeby aparat go odczytał.
 */
export function BoosterQr({ id, code, open }: { id: string; code: string; open: boolean }) {
  const t = useTranslations("Boosters");
  const origin = useOrigin();
  const url = origin ? `${origin}/cards/boosters/${id}` : "";
  return (
    <details className={styles.box} open={open}>
      <summary className={styles.summary}>{t("qrShow")}</summary>
      <p className={styles.hint}>{t("qrHint")}</p>
      <QrSvg value={url} label={t("qrLabel")} className={styles.qr} />
      <p className={styles.code}>
        {t("qrCode")} <strong>{code}</strong>
      </p>
    </details>
  );
}
