// Sklepy i ligi: czysta logika bez bazy, z testami.

/** Adres z nazwy: małe litery, bez polskich znaków, słowa rozdzielone „-”. */
export function slugify(name: string): string {
  return name
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");
}

/** Poprawny adres: 2–50 znaków, małe litery, cyfry i pojedyncze „-”. */
export function isValidSlug(slug: string): boolean {
  return slug.length >= 2 && slug.length <= 50 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Kontrast dwóch kolorów #RRGGBB według WCAG (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// Tła aplikacji (tokens.css): jasny i ciemny motyw.
const LIGHT_BACKGROUNDS = ["#e4e9f0", "#fafbfd"];
const DARK_BACKGROUNDS = ["#0f1626", "#18223a"];

/**
 * Kolor sklepu musi być czytelny w obu motywach: kontrast co najmniej 3:1
 * z tłami jasnego i ciemnego motywu (próg dla elementów graficznych i dużego tekstu).
 */
export function accentReadable(hex: string): { light: boolean; dark: boolean } {
  return {
    light: LIGHT_BACKGROUNDS.every((bg) => contrastRatio(hex, bg) >= 3),
    dark: DARK_BACKGROUNDS.every((bg) => contrastRatio(hex, bg) >= 3),
  };
}

export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}
