// Teksty prawne w Markdownie według języka interfejsu (wersja: src/config/legal.ts).

import privacyEn from "./privacy.en";
import privacyPl from "./privacy.pl";
import termsEn from "./terms.en";
import termsPl from "./terms.pl";

export function legalText(kind: "terms" | "privacy", locale: string): string {
  if (kind === "terms") return locale === "en" ? termsEn : termsPl;
  return locale === "en" ? privacyEn : privacyPl;
}
