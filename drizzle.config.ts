// Konfiguracja drizzle-kit: generowanie i uruchamianie migracji.
// Migracje używają DIRECT_URL (Session pooler), bo Transaction pooler nie nadaje się do zmian schematu.

import { defineConfig } from "drizzle-kit";

// Node sam wczytuje .env.local, bez dodatkowych paczek.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Brak pliku zgłosi niżej czytelny błąd.
}

const url = process.env.DIRECT_URL;
if (!url) {
  throw new Error(
    "Brak DIRECT_URL w .env.local. Instrukcja: docs/development.md, sekcja „Baza danych”.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url },
  // Pilnuje, żeby migracje nie usuwały niczego bez pytania.
  strict: true,
  verbose: true,
});
