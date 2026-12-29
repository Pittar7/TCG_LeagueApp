"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import styles from "./CardModal.module.css";

/*
 * Okienko z kartą nad Bazą kart. Otwiera się od razu po wejściu na adres karty z listy.
 * Zamknięcie (×, Escape, kliknięcie obok) cofa adres w historii, więc lista z filtrami
 * i przewinięciem zostaje, a przycisk „wstecz” w przeglądarce też zamyka okno.
 */
export function CardModal({ children }: { children: ReactNode }) {
  const t = useTranslations("CardDatabase.card");
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);

  // Otwieramy przy pokazaniu i zamykamy przy schowaniu. Next.js przy cofaniu nie usuwa
  // okna, tylko je chowa (zachowuje stan), a otwarty <dialog> zostałby wtedy na wierzchu.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    closing.current = false;
    return () => dialog?.close();
  }, []);

  function close() {
    if (closing.current) return;
    closing.current = true;
    router.back();
  }

  function onBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) close();
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label={t("dialogLabel")}
      onClick={onBackdropClick}
      onCancel={(event) => {
        // Escape: zamykamy przez historię, a nie samą przeglądarką
        event.preventDefault();
        close();
      }}
    >
      <div className={styles.content}>
        <button type="button" className={styles.close} onClick={close} aria-label={t("close")}>
          <svg
            viewBox="0 0 24 24"
            width="24"
            height="24"
            aria-hidden="true"
            className={styles.icon}
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {children}
      </div>
    </dialog>
  );
}
