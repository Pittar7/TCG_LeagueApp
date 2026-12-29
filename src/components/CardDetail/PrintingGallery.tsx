"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { CardImage } from "@/components/CardImage/CardImage";
import styles from "./PrintingGallery.module.css";

export type GalleryPrinting = {
  key: string;
  imageUrl: string | null;
  imageLargeUrl: string | null;
  /** Gotowy opis, np. „Imperion · IMP087 · Foil”. */
  label: string;
  missing: boolean;
};

/**
 * Duża grafika i miniatury różnych grafik karty (wersje z tą samą grafiką są połączone).
 * Kliknięcie miniatury zmienia dużą grafikę. Przy jednej grafice miniatur nie ma.
 */
export function PrintingGallery({
  name,
  printings,
}: {
  name: string;
  printings: GalleryPrinting[];
}) {
  const t = useTranslations("CardDatabase.card");
  const [selectedKey, setSelectedKey] = useState(printings[0]?.key);
  const mainRef = useRef<HTMLDivElement>(null);

  // Na wąskim ekranie duża grafika jest nad miniaturami: przewijamy do niej, żeby było widać zmianę.
  function select(key: string) {
    setSelectedKey(key);
    const main = mainRef.current;
    if (main && main.getBoundingClientRect().top < 0) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      main.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }
  const selected = printings.find((p) => p.key === selectedKey) ?? printings[0];

  return (
    <div className={styles.gallery}>
      <div className={styles.main} ref={mainRef}>
        <CardImage
          src={selected?.imageLargeUrl ?? selected?.imageUrl ?? null}
          name={name}
          sizes="(min-width: 64rem) 26rem, (min-width: 40rem) 22rem, 90vw"
          priority
        />
        {selected && <p className={styles.caption}>{selected.label}</p>}
      </div>

      {printings.length > 1 && (
        <div>
          <h3 className={styles.title}>{t("printings", { count: printings.length })}</h3>
          <ul className={styles.thumbs}>
            {printings.map((p) => (
              <li key={p.key}>
                <button
                  type="button"
                  className={styles.thumb}
                  aria-pressed={p.key === selected?.key}
                  onClick={() => select(p.key)}
                >
                  <CardImage src={p.imageUrl} name={name} sizes="5rem" />
                  <span className={styles.thumbLabel}>
                    {p.label}
                    {p.missing && ` · ${t("missing")}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
