"use client";

import Image from "next/image";
import { useState } from "react";
import styles from "./CardImage.module.css";

type Props = {
  src: string | null;
  /** Nazwa karty: tekst alternatywny i napis na zastępczym obrazku. */
  name: string;
  /** Szerokość obrazka w układzie strony, dla przeglądarki (atrybut sizes). */
  sizes: string;
  priority?: boolean;
};

/*
 * Grafika karty w stałym formacie (5:7). Zanim się wczyta, widać tło w kształcie karty,
 * więc układ nie skacze. Gdy serwer wydawcy nie odpowie, pokazujemy zastępczy obrazek z nazwą.
 * Grafiki ładujemy wprost z serwera wydawcy, bez przetwarzania przez nasz serwer (unoptimized).
 */
export function CardImage({ src, name, sizes, priority = false }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;

  return (
    <div className={styles.frame}>
      {failed ? (
        <div className={styles.fallback} role="img" aria-label={name}>
          <span>{name}</span>
        </div>
      ) : (
        <Image
          src={src}
          alt={name}
          width={600}
          height={840}
          sizes={sizes}
          unoptimized
          priority={priority}
          className={styles.image}
          onError={() => setFailedSrc(src)}
        />
      )}
    </div>
  );
}
