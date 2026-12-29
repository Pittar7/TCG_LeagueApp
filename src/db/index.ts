// Połączenie z bazą danych. Używane wyłącznie po stronie serwera.
//
// Aplikacja łączy się przez Transaction pooler Supabase (port 6543), dlatego:
// - prepare: false, bo pooler w tym trybie nie obsługuje nazwanych zapytań przygotowanych,
// - max_pipeline: 1, bo starsze wersje poolera zawieszają się na zapytaniach wysyłanych seriami,
// - query_timeout, żeby zawieszony pooler nie blokował aplikacji.

import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { getServerEnv } from "@/lib/env";
import * as schema from "@/db/schema";

function createClient() {
  return postgres(getServerEnv().databaseUrl, {
    prepare: false,
    max_pipeline: 1,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    query_timeout: 15,
  });
}

// Połączenie powstaje przy pierwszym użyciu, a nie przy wczytaniu pliku.
// Dzięki temu build działa bez .env.local, a brak zmiennej zgłasza dopiero pierwsze zapytanie.
// W trybie deweloperskim Next przeładowuje moduły przy każdej zmianie, więc trzymamy
// połączenie w zmiennej globalnej, żeby nie otwierać nowych za każdym razem.
const globalForDb = globalThis as unknown as {
  dbInstance?: ReturnType<typeof drizzle<typeof schema>>;
};

export type Database = NonNullable<typeof globalForDb.dbInstance>;

export function getDb(): Database {
  if (!globalForDb.dbInstance) {
    globalForDb.dbInstance = drizzle({ client: createClient(), schema });
  }
  return globalForDb.dbInstance;
}
