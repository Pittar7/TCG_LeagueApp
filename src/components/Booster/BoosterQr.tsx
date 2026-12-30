"use client";

import qrcode from "qrcode-generator";
import { useTranslations } from "next-intl";
import { useMemo, useSyncExternalStore } from "react";
import styles from "./BoosterQr.module.css";

/** Adres strony w przeglądarce (na serwerze pusty: kod QR pojawia się po wczytaniu). */
function useOrigin() {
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
  const modules = useMemo(() => {
    if (!url) return null;
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    const size = qr.getModuleCount();
    const cells: string[] = [];
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (qr.isDark(row, col)) cells.push(`M${col + 4},${row + 4}h1v1h-1z`);
      }
    }
    return { size: size + 8, path: cells.join("") };
  }, [url]);

  return (
    <details className={styles.box} open={open}>
      <summary className={styles.summary}>{t("qrShow")}</summary>
      <p className={styles.hint}>{t("qrHint")}</p>
      {modules && (
        <svg
          className={styles.qr}
          viewBox={`0 0 ${modules.size} ${modules.size}`}
          role="img"
          aria-label={t("qrLabel")}
          shapeRendering="crispEdges"
        >
          <rect width={modules.size} height={modules.size} fill="#ffffff" />
          <path d={modules.path} fill="#000000" />
        </svg>
      )}
      <p className={styles.code}>
        {t("qrCode")} <strong>{code}</strong>
      </p>
    </details>
  );
}
