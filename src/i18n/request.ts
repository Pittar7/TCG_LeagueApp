import { getRequestConfig } from "next-intl/server";

/** Obsługiwane języki interfejsu. Polski jest domyślny. */
export const locales = ["pl", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pl";

/*
 * Na razie język jest stały (polski). Przełącznik języka dojdzie razem z kontami,
 * a wybór trafi do ustawień gracza. Teksty angielskie są już w messages/en.json.
 */
export default getRequestConfig(async () => {
  const locale: Locale = defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
