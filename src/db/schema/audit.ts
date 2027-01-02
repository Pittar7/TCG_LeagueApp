// Log zmian: kto, co, kiedy, stan przed i po.
// Wpisy tylko dopisujemy. Aplikacja nigdy ich nie edytuje ani nie usuwa.

import { bigserial, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { createdAt } from "./_columns";
import { profiles } from "./people";

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    // Kto wykonał akcję. Puste dla akcji systemowych, np. skryptu.
    actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "restrict" }),
    // Nazwa akcji, np. "role.grant", "card.import".
    action: text("action").notNull(),
    // Czego dotyczy akcja, np. "profile" i jego id.
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_target_idx").on(t.targetType, t.targetId),
    index("audit_log_created_idx").on(t.createdAt),
    // Filtr „kto” w Panelu → Logi (12.70)
    index("audit_log_actor_idx").on(t.actorId, t.createdAt),
  ],
).enableRLS();
