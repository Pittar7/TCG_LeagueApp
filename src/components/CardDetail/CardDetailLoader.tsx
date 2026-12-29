import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import type { AdminField } from "@/components/CardAdmin/CardAdminPanel";
import { formatValue } from "@/components/CardImport/formatValue";
import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import type { EditableField } from "@/games/types";
import { isAllowed } from "@/server/admin-access";
import { readField } from "@/server/card-rules/apply";
import { getCardBySlug, type CardPageData } from "@/server/cards/queries";
import { CardDetail } from "./CardDetail";

/**
 * Wczytuje kartę z bazy i pokazuje ją. Ten sam komponent jest na pełnej stronie karty
 * i w okienku nad Bazą kart. Musi być w Suspense.
 * Kartę ukrytą i narzędzia admina widzi tylko osoba z uprawnieniem cards.manage.
 */
export async function CardDetailLoader({
  gameSlug,
  slug,
}: {
  gameSlug: string;
  slug: Promise<string>;
}) {
  await connection();
  const card = await getCardBySlug(getDb(), gameSlug, await slug);
  const admin = await isAllowed("cards.manage");
  if (!card || (card.hidden && !admin)) notFound();

  return (
    <CardDetail
      card={card}
      gameSlug={gameSlug}
      adminFields={admin ? await adminFields(card, gameSlug) : undefined}
    />
  );
}

/** Wartość pola jako tekst do pola formularza. */
function toInput(field: EditableField, value: unknown): string | string[] {
  switch (field.kind) {
    case "integer":
      return typeof value === "number" ? String(value) : "";
    case "stat": {
      const stat = value as { kind?: string; value?: number } | undefined;
      if (stat?.kind === "value") return String(stat.value);
      if (stat?.kind === "variable") return "X";
      return "";
    }
    case "multiChoice":
      return Array.isArray(value) ? (value as string[]) : [];
    case "list":
      return Array.isArray(value) ? (value as string[]).join(", ") : "";
    case "boolean":
      return value === true ? "true" : "false";
    default:
      return typeof value === "string" ? value : "";
  }
}

async function adminFields(card: CardPageData, gameSlug: string): Promise<AdminField[]> {
  const g = await getTranslations("Games");
  const t = await getTranslations("CardImport");
  const labels = { yes: t("yes"), no: t("no"), empty: t("empty") };
  const optionLabel = (kind: string, value: string) => {
    const key = `${gameSlug}.${kind}.${value}` as "eoa.cardTypes.Unit";
    return g.has(key) ? g(key) : value;
  };
  const optionKind: Record<string, string> = {
    cardType: "cardTypes",
    rarity: "rarities",
    colors: "colors",
  };

  return getGame(gameSlug).editableCardFields.map((field) => {
    const labelKey = `${gameSlug}.fields.${field.key}` as "eoa.fields.cost";
    return {
      key: field.key,
      kind: field.kind,
      label: g.has(labelKey) ? g(labelKey) : field.key,
      options: field.options?.map((value) => ({
        value,
        label: optionLabel(optionKind[field.key] ?? "", value),
      })),
      sourceText: formatValue(readField(card.source, field.key), labels),
      input: toInput(field, readField(card, field.key)),
      corrected: card.correctedFields.includes(field.key),
    };
  });
}
