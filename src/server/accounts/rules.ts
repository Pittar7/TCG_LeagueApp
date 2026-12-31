// Konta: czyste sprawdzanie pól rejestracji i logowania (bez bazy i Supabase).

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

/** Hasło: 8–72 znaki (górna granica to limit algorytmu bcrypt w Supabase). */
export function passwordOk(value: string): boolean {
  return value.length >= PASSWORD_MIN && value.length <= PASSWORD_MAX;
}

/** Adres powrotu po zalogowaniu: tylko ścieżka w aplikacji, nigdy inny serwer. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/account";
  }
  return value;
}

/** Zgłoszenie w sezonie, który trwa albo ma otwarte zapisy (do limitu zmian, 10.6). */
export type OngoingEntry = {
  seasonName: string;
  leagueName: string;
  /** Kiedy gracz zgłosił się do sezonu. */
  enteredAt: Date;
};

/**
 * Limit „raz na sezon” (10.6): zmiana zrobiona po zgłoszeniu do sezonu, który jeszcze trwa,
 * blokuje kolejną do końca tego sezonu. Zwraca sezony, które blokują zmianę (pusta lista = można).
 * Kto nie jest w żadnym trwającym sezonie albo jeszcze nic nie zmieniał, zmienia bez limitu.
 */
export function blockingEntries(
  lastChangedAt: Date | null,
  ongoing: OngoingEntry[],
): OngoingEntry[] {
  if (!lastChangedAt) return [];
  return ongoing.filter((entry) => lastChangedAt.getTime() >= entry.enteredAt.getTime());
}
