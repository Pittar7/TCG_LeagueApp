"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import styles from "./PhotoGallery.module.css";

/**
 * Zdjęcia boostera: miniatury, a stuknięcie otwiera zdjęcie na cały ekran (<dialog>).
 * W powiększeniu można przewijać i powiększać palcami jak zwykły obrazek.
 */
export function PhotoGallery({ photoIds }: { photoIds: string[] }) {
  const t = useTranslations("Boosters");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<number | null>(null);

  function show(index: number) {
    setOpen(index);
    dialogRef.current?.showModal();
  }

  return (
    <>
      <ul className={styles.list}>
        {photoIds.map((id, i) => (
          <li key={id}>
            <button
              type="button"
              className={styles.thumb}
              onClick={() => show(i)}
              aria-label={t("openPhoto", { n: i + 1 })}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- zdjęcie z naszej trasy, z kontrolą dostępu */}
              <img src={`/cards/boosters/photo/${id}`} alt="" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current?.close();
        }}
        aria-label={t("photoDialog")}
      >
        {open !== null && (
          <div className={styles.viewer}>
            <div className={styles.toolbar}>
              <span>{t("photoOf", { n: open + 1, total: photoIds.length })}</span>
              {photoIds.length > 1 && (
                <>
                  <button
                    type="button"
                    className={styles.toolButton}
                    onClick={() =>
                      setOpen((o) => (o === null ? o : (o - 1 + photoIds.length) % photoIds.length))
                    }
                  >
                    {t("prevPhoto")}
                  </button>
                  <button
                    type="button"
                    className={styles.toolButton}
                    onClick={() => setOpen((o) => (o === null ? o : (o + 1) % photoIds.length))}
                  >
                    {t("nextPhoto")}
                  </button>
                </>
              )}
              <button
                type="button"
                className={styles.toolButton}
                onClick={() => dialogRef.current?.close()}
              >
                {t("closePhoto")}
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- zdjęcie z naszej trasy, z kontrolą dostępu */}
            <img
              src={`/cards/boosters/photo/${photoIds[open]}`}
              alt={t("photoOf", { n: open + 1, total: photoIds.length })}
              className={styles.full}
            />
          </div>
        )}
      </dialog>
    </>
  );
}
