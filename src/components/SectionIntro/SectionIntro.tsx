import styles from "./SectionIntro.module.css";

/** Krótki opis podzakładki: czym jest ta część aplikacji (np. że Baza kart to nie Twoja kolekcja). */
export function SectionIntro({ children }: { children: string }) {
  return <p className={styles.intro}>{children}</p>;
}
