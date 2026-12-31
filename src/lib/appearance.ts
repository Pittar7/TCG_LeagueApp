// Ustawienia wyglądu (specyfikacja 12.8): wspólne dla serwera (zapis przy koncie)
// i przeglądarki (localStorage + atrybuty na <html>, które czyta skrypt w layout.tsx).

export type ThemeChoice = "system" | "light" | "dark";
export type ContrastChoice = "system" | "more" | "normal";
export type TextSize = "100" | "125" | "150";

export type Appearance = {
  theme: ThemeChoice;
  contrast: ContrastChoice;
  textSize: TextSize;
  /** Tła sezonu i gracza (11.3). Na razie tylko zapamiętane, tła dojdą później. */
  backgrounds: boolean;
};

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "system",
  contrast: "system",
  textSize: "100",
  backgrounds: true,
};

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];
export const CONTRAST_CHOICES: readonly ContrastChoice[] = ["system", "more", "normal"];
export const TEXT_SIZES: readonly TextSize[] = ["100", "125", "150"];

const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/** Dowolne dane (z bazy, formularza albo przeglądarki) → poprawne ustawienia. Nieznane pola znikają. */
export function cleanAppearance(raw: unknown): Appearance {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    theme: pick(THEME_CHOICES, value.theme, DEFAULT_APPEARANCE.theme),
    contrast: pick(CONTRAST_CHOICES, value.contrast, DEFAULT_APPEARANCE.contrast),
    textSize: pick(TEXT_SIZES, value.textSize, DEFAULT_APPEARANCE.textSize),
    backgrounds:
      typeof value.backgrounds === "boolean" ? value.backgrounds : DEFAULT_APPEARANCE.backgrounds,
  };
}

export const sameAppearance = (a: Appearance, b: Appearance) =>
  a.theme === b.theme &&
  a.contrast === b.contrast &&
  a.textSize === b.textSize &&
  a.backgrounds === b.backgrounds;

// Klucze w localStorage czytane przez skrypt w layout.tsx przed pierwszym wyświetleniem strony.
const KEYS = {
  theme: "theme",
  contrast: "contrast",
  textSize: "textSize",
  backgrounds: "backgrounds",
};

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Przeglądarka może blokować zapis (np. tryb prywatny). Zmiana działa do odświeżenia strony.
  }
}

/** Ustawienia zapisane w tej przeglądarce (tylko w przeglądarce). */
export function readLocalAppearance(): Appearance {
  try {
    return cleanAppearance({
      theme: localStorage.getItem(KEYS.theme) ?? "system",
      contrast: localStorage.getItem(KEYS.contrast) ?? "system",
      textSize: localStorage.getItem(KEYS.textSize) ?? "100",
      backgrounds: localStorage.getItem(KEYS.backgrounds) !== "off",
    });
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/** Stosuje ustawienia na stronie i zapisuje je w przeglądarce (tylko w przeglądarce). */
export function applyAppearance(appearance: Appearance) {
  const root = document.documentElement;
  if (appearance.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = appearance.theme;
  const systemContrast = window.matchMedia("(prefers-contrast: more)").matches;
  root.dataset.contrast =
    appearance.contrast === "more" || (appearance.contrast === "system" && systemContrast)
      ? "more"
      : "normal";
  if (appearance.textSize === "100") delete root.dataset.textSize;
  else root.dataset.textSize = appearance.textSize;
  root.dataset.backgrounds = appearance.backgrounds ? "on" : "off";

  store(KEYS.theme, appearance.theme === "system" ? null : appearance.theme);
  store(KEYS.contrast, appearance.contrast === "system" ? null : appearance.contrast);
  store(KEYS.textSize, appearance.textSize === "100" ? null : appearance.textSize);
  store(KEYS.backgrounds, appearance.backgrounds ? null : "off");
}
