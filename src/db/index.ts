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

// W trybie deweloperskim Next przeładowuje moduły przy każdej zmianie.
// Trzymamy klienta w zmiennej globalnej, żeby nie otwierać nowych połączeń za każdym razem.
const globalForDb = globalThis as unknown as { dbClient?: ReturnType<typeof createClient> };

const client = globalForDb.dbClient ?? createClient();
if (process.env.NODE_ENV !== "production") {
  globalForDb.dbClient = client;
}

export const db = drizzle({ client, schema });
