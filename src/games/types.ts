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

// --- Katalog kart ze źródła (np. API wydawcy) ------------------------------------
// Wspólny format, w którym moduł gry oddaje karty do importu. Import porównuje go z bazą.

export type CatalogSet = {
  code: string;
  name: string;
  /** RRRR-MM-DD albo null. */
  releaseDate: string | null;
  isPublic: boolean;
};

export type CatalogCard = {
  name: string;
  cardType: string;
  /** Posortowane alfabetycznie, żeby porównanie nie zależało od kolejności. */
  colors: string[];
  rarity: string;
  cost: number | null;
  rulesText: string;
  rulesPlain: string;
  flavorText: string;
  /** Cechy zależne od gry. Tylko wartości JSON. */
  attributes: Record<string, unknown>;
};

export type CatalogPrinting = {
  key: string;
  cardName: string;
  setCode: string;
  externalId: string;
  printNumber: string;
  finish: string;
  variant: string;
  artist: string;
  imageUrl: string | null;
  imageLargeUrl: string | null;
  isStarterCard: boolean;
};

export type CardCatalog = {
  sets: CatalogSet[];
  cards: CatalogCard[];
  printings: CatalogPrinting[];
};

/** Wynik pobrania katalogu. Błędy blokują import, ostrzeżenia nie. */
export type CatalogResult = {
  source: string;
  errors: string[];
  warnings: string[];
  catalog?: CardCatalog;
};

// --- Poprawki admina ---------------------------------------------------------------

/**
 * Rodzaj pola, które admin może poprawić:
 * integer: liczba albo brak, stat: statystyka gry (liczba, X, brak), text: krótki tekst,
 * longText: tekst wielowierszowy, choice: jedna wartość z listy, multiChoice: jedna lub więcej,
 * list: dowolne wartości rozdzielone przecinkami, boolean: tak/nie.
 */
export type EditableFieldKind =
  "integer" | "stat" | "text" | "longText" | "choice" | "multiChoice" | "list" | "boolean";

/**
 * Pole karty do poprawki. key to pole karty (cardType, colors, rarity, cost, rulesText,
 * flavorText) albo cecha gry w formacie "attributes.<nazwa>".
 */
export type EditableField = {
  key: string;
  kind: EditableFieldKind;
  options?: readonly string[];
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
  /** Ile kopii jednej karty to pełny zestaw (playset) w kolekcji. */
  playsetSize: number;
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
  /** Podtypy karty (np. Vampire, Beast) z jej cech zależnych od gry. Do filtra w Bazie kart. */
  cardSubtypes(attributes: Record<string, unknown>): string[];
  /** Pola karty, które admin może poprawić. Nazwy nie można: po niej import rozpoznaje kartę. */
  editableCardFields: readonly EditableField[];
  /** Tekst zasad bez znaczników, do wyszukiwania (po poprawce tekstu zdolności). */
  rulesPlainText(text: string): string;
  /** Pobiera aktualny katalog kart ze źródła gry (np. API wydawcy). */
  fetchCatalog(): Promise<CatalogResult>;
};
