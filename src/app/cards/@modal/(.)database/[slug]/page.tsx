import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CardDetailLoader } from "@/components/CardDetail/CardDetailLoader";
import { CardModal } from "@/components/CardDetail/CardModal";

const GAME_SLUG = "eoa";

/*
 * Karta w okienku nad Bazą kart. Next.js pokazuje tę stronę zamiast pełnej strony karty,
 * gdy przechodzimy do karty z listy. Wejście wprost na adres (albo odświeżenie) pokazuje
 * pełną stronę z /cards/database/[slug].
 */
export default async function CardModalPage({ params }: PageProps<"/cards/database/[slug]">) {
  const t = await getTranslations("CardDatabase");
  return (
    <CardModal>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <CardDetailLoader gameSlug={GAME_SLUG} slug={params.then((p) => p.slug)} />
      </Suspense>
    </CardModal>
  );
}
