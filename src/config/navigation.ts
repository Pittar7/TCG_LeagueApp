// Główne sekcje aplikacji i podzakładki Kart.
// Jedna lista dla paska na komputerze, menu na telefonie, stopki i kafelków na stronie startowej.
// Etykiety są w messages/*.json pod kluczem Nav.<key> i CardsNav.<key>.

export type NavKey = "leagues" | "cards" | "announcements" | "account" | "admin";

export type NavItem = {
  key: NavKey;
  href: string;
};

export const NAV_ITEMS: readonly NavItem[] = [
  { key: "leagues", href: "/leagues" },
  { key: "cards", href: "/cards" },
  { key: "announcements", href: "/announcements" },
  { key: "account", href: "/account" },
  // Do czasu przełącznika kont widoczny dla wszystkich. Potem tylko dla adminów.
  { key: "admin", href: "/admin" },
];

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

/** Czy adres należy do sekcji: dokładnie ten sam albo jego podstrona. Strona główna tylko dokładnie. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
