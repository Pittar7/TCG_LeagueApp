import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getDb } from "@/db";
import { getCardBySlug } from "@/server/cards/queries";
import { CardDetail } from "./CardDetail";

/**
 * Wczytuje kartę z bazy i pokazuje ją. Ten sam komponent jest na pełnej stronie karty
 * i w okienku nad Bazą kart. Musi być w Suspense.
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
  if (!card) notFound();
  return <CardDetail card={card} gameSlug={gameSlug} />;
}
