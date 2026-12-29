import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AutoHideHeader } from "@/components/AutoHideHeader/AutoHideHeader";
import { MainNav } from "@/components/MainNav/MainNav";
import { MobileMenu } from "@/components/MobileMenu/MobileMenu";
import { ThemeSwitcher } from "@/components/ThemeSwitcher/ThemeSwitcher";
import styles from "./AppHeader.module.css";

/*
 * Górny pasek.
 * Telefon i tablet: przycisk menu, nazwa aplikacji, przełączniki motywu.
 * Komputer (od 64rem): nazwa aplikacji, zakładki, przełączniki motywu.
 * Miejsce na ścieżkę „EoA › Sezon › Sklep” dojdzie razem z sezonami.
 */
export async function AppHeader() {
  const t = await getTranslations("App");
  const nav = await getTranslations("Nav");

  return (
    <AutoHideHeader>
      <div className={styles.inner}>
        <MobileMenu />
        {/* Opis zaczyna się od widocznej nazwy, żeby sterowanie głosem działało po nazwie */}
        <Link href="/" className={styles.brand} aria-label={nav("brandLabel", { name: t("name") })}>
          {t("name")}
        </Link>
        <MainNav />
        <div className={styles.end}>
          <ThemeSwitcher />
        </div>
      </div>
    </AutoHideHeader>
  );
}
