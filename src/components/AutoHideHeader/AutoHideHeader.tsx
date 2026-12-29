"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./AutoHideHeader.module.css";

// Niski ekran, np. telefon trzymany poziomo. Ta sama wartość co w tokens.css.
const LOW_SCREEN = "(max-height: 30rem)";
// Po ilu pikselach przewijania w dół pasek się chowa i jak mały ruch w górę go przywraca.
const HIDE_AFTER = 48;
const SHOW_ON_UP = 4;

/*
 * Przyklejony nagłówek. Na niskim ekranie chowa się przy przewijaniu w dół
 * i wraca przy lekkim ruchu w górę, żeby zostawić więcej miejsca na treść.
 * Na pozostałych ekranach jest zawsze widoczny.
 */
export function AutoHideHeader({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const media = window.matchMedia(LOW_SCREEN);

    function onScroll() {
      const y = window.scrollY;
      const delta = y - lastY.current;
      if (!media.matches || y < HIDE_AFTER) {
        setHidden(false);
      } else if (delta > 0) {
        setHidden(true);
      } else if (delta < -SHOW_ON_UP) {
        setHidden(false);
      }
      lastY.current = y;
    }

    function onMediaChange() {
      if (!media.matches) setHidden(false);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    media.addEventListener("change", onMediaChange);
    return () => {
      window.removeEventListener("scroll", onScroll);
      media.removeEventListener("change", onMediaChange);
    };
  }, []);

  return (
    <header
      className={styles.header}
      data-hidden={hidden ? "true" : undefined}
      // Fokus klawiatury w nagłówku zawsze go pokazuje.
      onFocus={() => setHidden(false)}
    >
      {children}
    </header>
  );
}
