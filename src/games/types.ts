// Wspólny opis gry. Rdzeń aplikacji rozmawia z grą wyłącznie przez ten interfejs,
// a wszystko, co zależy od konkretnej gry, jest w jej module w src/games/<gra>/.

/** Kolor (frakcja) karty i zmienna CSS z tokens.css, która go rysuje. */
export type GameColor = {
  value: string;
  cssVar: string;
  /** Czy kolor liczy się do limitu kolorów w talii. W EoA Neutral się nie liczy. */
  countsTowardLimit: boolean;
};

/** Pozycja na liście talii: nazwa karty i liczba kopii. */
export type DeckEntry = {
  name: string;
  count: number;
};

export type Deck = {
  main: readonly DeckEntry[];
  sideboard: readonly DeckEntry[];
};

/** Problem w talii. Tekst dla gracza powstaje z kodu i parametrów w plikach tłumaczeń. */
export type DeckIssue =
  | { code: "main-too-small"; min: number; actual: number }
  | { code: "main-too-large"; max: number; actual: number }
  | { code: "sideboard-too-large"; max: number; actual: number }
  | { code: "too-many-copies"; name: string; max: number; actual: number }
  | { code: "too-many-colors"; max: number; colors: string[] }
  | { code: "unknown-card"; name: string }
  | { code: "invalid-count"; name: string; count: number };

/** Zasady talii w jednym formacie. Brak wartości oznacza brak limitu. */
export type DeckFormat = {
  id: string;
  mainMin: number;
  mainMax?: number;
  /** Ile kopii jednej nazwy w talii głównej i sideboardzie razem. */
  maxCopiesPerName?: number;
  maxColors?: number;
  sideboardMax?: number;
  /** Minimalna liczba boosterów w puli (np. sealed). Dotyczy puli, nie talii. */
  poolMinBoosters?: number;
};

export type GameModule = {
  slug: string;
  name: string;
  /** Link do oficjalnych zasad. Aplikacja ich nie kopiuje. */
  rulesUrl: string;
  colors: readonly GameColor[];
  cardTypes: readonly string[];
  rarities: readonly string[];
  finishes: readonly string[];
  variants: readonly string[];
  boosterSize: { min: number; max: number };
  starterSize: number;
  formats: readonly DeckFormat[];
  /**
   * Sprawdza talię w formacie. colorOf zwraca kolor karty po nazwie
   * albo undefined, gdy karty nie ma w bazie.
   */
  validateDeck(
    deck: Deck,
    formatId: string,
    colorOf: (name: string) => string | undefined,
  ): DeckIssue[];
};
