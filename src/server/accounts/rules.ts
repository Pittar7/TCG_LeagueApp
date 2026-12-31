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
