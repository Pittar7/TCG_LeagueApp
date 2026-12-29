// Zmienne środowiskowe serwera, sprawdzane przy pierwszym użyciu.
// "server-only" przerywa build, jeśli ten plik trafi do kodu przeglądarki.

import "server-only";

type ServerEnv = {
  databaseUrl: string;
};

let cached: ServerEnv | undefined;

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Brak zmiennej ${name}. Skopiuj .env.example jako .env.local i uzupełnij wartości (docs/development.md, sekcja „Baza danych”).`,
    );
  }
  return value;
}

export function getServerEnv(): ServerEnv {
  cached ??= {
    databaseUrl: required("DATABASE_URL"),
  };
  return cached;
}
