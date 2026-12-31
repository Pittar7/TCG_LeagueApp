import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { InstallApp } from "@/components/Pwa/InstallApp";
import { QuickLinks } from "@/components/QuickLinks/QuickLinks";
import styles from "./page.module.css";

/*
 * Strona startowa: powitanie, najnowsze ogłoszenia i kafelki szybkiego przejścia.
 * Ogłoszenia dojdą razem z modułem ogłoszeń. Na razie widać pusty stan z linkiem.
 */
export default async function HomePage() {
  const t = await getTranslations("Home");

  return (
    <>
      <section className={styles.welcome}>
        <h1>{t("title")}</h1>
        <p className={styles.lead}>{t("lead")}</p>
      </section>

      {/* „Dodaj do ekranu głównego” (12.65); znika po instalacji albo „Nie pokazuj więcej” */}
      <InstallApp variant="card" />

      <section className={styles.news} aria-labelledby="home-news">
        <div className={styles.sectionTop}>
          <h2 id="home-news">{t("newsTitle")}</h2>
          <Link href="/announcements">{t("newsAll")}</Link>
        </div>
        <p className={styles.empty}>{t("newsEmpty")}</p>
      </section>

      <section className={styles.shortcuts} aria-labelledby="home-shortcuts">
        <h2 id="home-shortcuts">{t("shortcutsTitle")}</h2>
        <QuickLinks />
      </section>
    </>
  );
}
