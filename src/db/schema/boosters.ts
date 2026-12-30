// Boostery otwarte przez graczy (specyfikacja 5.4, 12.56).
// Wpis należy do zgłoszenia gracza w sezonie. Karty trafiają do kolekcji dopiero
// po potwierdzeniu przez świadka (collection_grants ze źródłem "booster").
// Zdjęć się nie podmienia ani nie usuwa: są dowodem z datą wgrania.

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id } from "./_columns";
import { cardSets, cards } from "./cards";
import { seasonEntries } from "./entries";
import { profiles } from "./people";

export const boosterStatusEnum = pgEnum("booster_status", [
  "pending_witness",
  "pending_admin",
  "returned",
  "approved",
  "withdrawn",
]);

// Powód boostera ponad limit: zaległy, dodatkowy, inny (5.4).
export const boosterReasonEnum = pgEnum("booster_reason", ["backlog", "extra", "other"]);

export const boosterOpenings = pgTable(
  "booster_openings",
  {
    id: id(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => seasonEntries.id, { onDelete: "restrict" }),
    setId: uuid("set_id")
      .notNull()
      .references(() => cardSets.id, { onDelete: "restrict" }),
    packCount: integer("pack_count").notNull().default(1),
    status: boosterStatusEnum("status").notNull().default("pending_witness"),
    witnessId: uuid("witness_id").references(() => profiles.id, { onDelete: "restrict" }),
    witnessedAt: timestamp("witnessed_at", { withTimezone: true }),
    // Komentarz świadka przy odesłaniu do poprawy.
    returnNote: text("return_note"),
    // Ponad limit (kolejny w okresie, kilka naraz, zaległy): po świadku decyduje admin.
    // Liczone przy wysyłce i przy poprawce, według dnia dodania wpisu.
    needsAdmin: boolean("needs_admin").notNull().default(false),
    reasonType: boosterReasonEnum("reason_type"),
    reasonNote: text("reason_note"),
    adminId: uuid("admin_id").references(() => profiles.id, { onDelete: "restrict" }),
    adminAt: timestamp("admin_at", { withTimezone: true }),
    // Dzień otwarcia boostera (czas polski): według niego booster należy do okresu.
    // Gracz: dzień wysłania. Admin (zaległe, gracz bez konta): data wpisana ręcznie.
    openedOn: date("opened_on")
      .notNull()
      .default(sql`(now() at time zone 'Europe/Warsaw')::date`),
    // Notatka admina przy boosterze wpisanym za gracza.
    adminNote: text("admin_note"),
    // Kto dodał wpis, gdy zrobił to admin za gracza. Puste, gdy gracz sam.
    addedBy: uuid("added_by").references(() => profiles.id, { onDelete: "restrict" }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("booster_openings_entry_idx").on(t.entryId),
    index("booster_openings_status_idx").on(t.status),
    check("booster_openings_pack_count", sql`${t.packCount} between 1 and 24`),
    // Booster ponad limit nie może być potwierdzony bez admina.
    check(
      "booster_openings_admin_required",
      sql`not (${t.needsAdmin} and ${t.status} = 'approved' and ${t.adminId} is null)`,
    ),
  ],
).enableRLS();

export const boosterCards = pgTable(
  "booster_cards",
  {
    id: id(),
    openingId: uuid("opening_id")
      .notNull()
      .references(() => boosterOpenings.id, { onDelete: "restrict" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "restrict" }),
    count: integer("count").notNull(),
  },
  (t) => [
    uniqueIndex("booster_cards_opening_card_key").on(t.openingId, t.cardId),
    check("booster_cards_count", sql`${t.count} between 1 and 99`),
  ],
).enableRLS();

export const boosterPhotos = pgTable(
  "booster_photos",
  {
    id: id(),
    openingId: uuid("opening_id")
      .notNull()
      .references(() => boosterOpenings.id, { onDelete: "restrict" }),
    // Ścieżka w magazynie zdjęć (folder lokalny albo Supabase Storage).
    path: text("path").notNull(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull(),
    // Podpis, który admin może później uzupełnić (12.12).
    caption: text("caption"),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("booster_photos_path_key").on(t.path),
    index("booster_photos_opening_idx").on(t.openingId),
  ],
).enableRLS();
