// Główne sekcje aplikacji i podzakładki Kart.
// Jedna lista dla paska na komputerze, menu na telefonie, stopki i kafelków na stronie startowej.
// Etykiety są w messages/*.json pod kluczem Nav.<key> i CardsNav.<key>.

export type NavKey = "leagues" | "cards" | "announcements" | "account" | "admin";

export type NavItem = {
  key: NavKey;
  href: string;
  /** Tylko dla osób z rolą admina. Nie ma tej pozycji w stopce ani w kafelkach strony startowej. */
  adminOnly?: boolean;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { key: "leagues", href: "/leagues" },
  { key: "cards", href: "/cards" },
  { key: "announcements", href: "/announcements" },
  { key: "account", href: "/account" },
  { key: "admin", href: "/admin", adminOnly: true },
];

/** Pozycje menu dla użytkownika: Panel tylko dla admina. */
export function navItemsFor(showAdmin: boolean): readonly NavItem[] {
  return NAV_ITEMS.filter((item) => showAdmin || !item.adminOnly);
}

// Strona główna. W menu na telefonie i w stopce jest osobną pozycją,
// na komputerze prowadzi do niej nazwa aplikacji w nagłówku.
export const HOME_HREF = "/";

export type CardsNavKey = "collection" | "decks" | "boosters" | "database";

export const CARDS_NAV_ITEMS: readonly { key: CardsNavKey; href: string }[] = [
  { key: "collection", href: "/cards/collection" },
  { key: "decks", href: "/cards/decks" },
  { key: "boosters", href: "/cards/boosters" },
  { key: "database", href: "/cards/database" },
];

export type AccountNavKey = "profile" | "games" | "appearance" | "security";

// Podzakładki Konta. Profil to sam adres /account, więc zaznaczamy go tylko dokładnie.
export const ACCOUNT_NAV_ITEMS: readonly { key: AccountNavKey; href: string; exact?: boolean }[] = [
  { key: "profile", href: "/account", exact: true },
  { key: "games", href: "/account/games" },
  { key: "appearance", href: "/account/appearance" },
  { key: "security", href: "/account/security" },
];

/** Czy adres należy do sekcji: dokładnie ten sam albo jego podstrona. Strona główna tylko dokładnie. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
