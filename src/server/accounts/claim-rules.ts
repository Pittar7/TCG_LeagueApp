// Kod do przejęcia profilu (12.64): 8 znaków bez mylących liter i cyfr (I, O, 0, 1),
// zapisywany jako XXXX-XXXX. Wielkość liter, spacje i myślniki przy wpisywaniu nie mają znaczenia.

export const CLAIM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CLAIM_CODE_LENGTH = 8;
export const CLAIM_VALID_DAYS = 7;
/** Nieudane próby na adres w ciągu godziny, po których wpisywanie kodu jest wstrzymane. */
export const CLAIM_MAX_FAILED_PER_HOUR = 10;

/** Kod z losowych bajtów (32 znaki alfabetu = 5 bitów na znak, bez przekłamań rozkładu). */
export function claimCodeFromBytes(bytes: Uint8Array): string {
  if (bytes.length < CLAIM_CODE_LENGTH) throw new Error("za mało losowych bajtów");
  const chars = Array.from(bytes.slice(0, CLAIM_CODE_LENGTH), (b) => CLAIM_ALPHABET[b % 32]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

/** Wpisany kod → 8 znaków albo null, gdy to na pewno nie jest kod. */
export function normalizeClaimCode(input: string | null | undefined): string | null {
  const code = (input ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CLAIM_CODE_LENGTH) return null;
  return [...code].every((c) => CLAIM_ALPHABET.includes(c)) ? code : null;
}

export const formatClaimCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
