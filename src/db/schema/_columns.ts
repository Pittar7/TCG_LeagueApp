// Wspólne kolumny używane w wielu tabelach.

import { timestamp, uuid } from "drizzle-orm/pg-core";

// Klucz główny: losowy UUID generowany przez bazę.
export const id = () => uuid("id").primaryKey().defaultRandom();

// Data utworzenia wiersza, zawsze ze strefą czasową.
export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
