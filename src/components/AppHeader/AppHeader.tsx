import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountMenu } from "@/components/AccountMenu/AccountMenu";
import { AutoHideHeader } from "@/components/AutoHideHeader/AutoHideHeader";
import { MainNav, MainNavLinks } from "@/components/MainNav/MainNav";
import { MobileMenu, MobileMenuView } from "@/components/MobileMenu/MobileMenu";
import { ThemeSwitcher } from "@/components/ThemeSwitcher/ThemeSwitcher";
import { Suspense, cache } from "react";
import { getDb } from "@/db";
import { allowedShops, isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import { AppearanceSync } from "@/components/Appearance/AppearanceSync";
import { storedAppearance } from "@/server/accounts/settings";
import { extrasCount } from "@/server/boosters/extras";
import { approvalCount } from "@/server/boosters/service";
import { pendingCounts } from "@/server/entries/service";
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
          <Suspense fallback={<ThemeSwitcher />}>
            <ThemeSwitcherForUser />
          </Suspense>
          {/* Przełącznik kont (12.63); do czasu odczytu sesji puste miejsce */}
          <Suspense>
            <AccountMenu />
          </Suspense>
        </div>
      </div>
    </AutoHideHeader>
  );
}

// Panel w menu tylko dla osób z rolą admina, z liczbą spraw do załatwienia.
// Do czasu sprawdzenia menu jest bez Panelu. Wynik liczony raz na żądanie.
const adminInfo = cache(async () => {
  if (!(await isAllowed("admin.panel"))) return { show: false, count: 0 };
  const user = await getCurrentUser();
  const counts = await pendingCounts(
    getDb(),
    await allowedShops("entries.starter"),
    user!.profileId,
  );
  const boosters = await approvalCount(
    getDb(),
    user!.profileId,
    await allowedShops("boosters.approve"),
  );
  const extras = await extrasCount(
    getDb(),
    user!.profileId,
    await allowedShops("boosters.approve"),
    await allowedShops("boosters.grant"),
  );
  return {
    show: true,
    count: counts.entries + counts.starters + counts.spectators + boosters + extras,
  };
});

async function MainNavForUser() {
  const { show, count } = await adminInfo();
  return <MainNav showAdmin={show} adminCount={count} />;
}

async function MobileMenuForUser() {
  const { show, count } = await adminInfo();
  return <MobileMenu showAdmin={show} adminCount={count} />;
}

// Zalogowany: przełączniki zapisują wygląd przy koncie, a zapis z konta trafia do tej przeglądarki.
async function ThemeSwitcherForUser() {
  const user = await getCurrentUser();
  if (!user) return <ThemeSwitcher />;
  const saved = await storedAppearance(getDb(), user.profileId);
  return (
    <>
      <ThemeSwitcher persist />
      <AppearanceSync saved={saved} />
    </>
  );
}
