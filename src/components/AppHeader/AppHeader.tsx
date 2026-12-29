import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AutoHideHeader } from "@/components/AutoHideHeader/AutoHideHeader";
import { MainNav, MainNavLinks } from "@/components/MainNav/MainNav";
import { MobileMenu, MobileMenuView } from "@/components/MobileMenu/MobileMenu";
import { Suspense } from "react";
import { ThemeSwitcher } from "@/components/ThemeSwitcher/ThemeSwitcher";
import { isAllowed } from "@/server/admin-access";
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
        {/* Adres strony jest znany dopiero przy wyświetleniu: do tego czasu menu bez zaznaczenia */}
        <Suspense fallback={<MobileMenuView pathname={null} />}>
          <MobileMenuForUser />
        </Suspense>
        {/* Opis zaczyna się od widocznej nazwy, żeby sterowanie głosem działało po nazwie */}
        <Link href="/" className={styles.brand} aria-label={nav("brandLabel", { name: t("name") })}>
          {t("name")}
        </Link>
        <Suspense fallback={<MainNavLinks pathname={null} />}>
          <MainNavForUser />
        </Suspense>
        <div className={styles.end}>
          <ThemeSwitcher />
        </div>
      </div>
    </AutoHideHeader>
  );
}

// Panel w menu tylko dla osób z rolą admina. Do czasu sprawdzenia menu jest bez Panelu.
async function MainNavForUser() {
  return <MainNav showAdmin={await isAllowed("admin.panel")} />;
}

async function MobileMenuForUser() {
  return <MobileMenu showAdmin={await isAllowed("admin.panel")} />;
}
