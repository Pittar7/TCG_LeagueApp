import Link from "next/link";
import { useTranslations } from "next-intl";
import { CardImage } from "@/components/CardImage/CardImage";
import { getGameUi } from "@/games/ui";
import type { CardListItem } from "@/server/cards/filters";
import styles from "./CardGrid.module.css";

/** Siatka grafik kart. Każdy kafelek prowadzi do strony karty. */
export function CardGrid({
  cards,
  gameSlug,
}: {
  cards: readonly CardListItem[];
  gameSlug: string;
}) {
  const t = useTranslations("Games");
  const { ColorLabel } = getGameUi(gameSlug);

  return (
    <ul className={styles.grid}>
      {cards.map((card, index) => (
        <li key={card.slug}>
          <Link href={`/cards/database/${card.slug}`} className={styles.tile}>
            <CardImage
              src={card.imageUrl}
              name={card.name}
              sizes="(min-width: 64rem) 14rem, (min-width: 40rem) 30vw, 46vw"
              priority={index < 6}
            />
            <span className={styles.name}>{card.name}</span>
            <span className={styles.meta}>
              {t(`${gameSlug}.cardTypes.${card.cardType}` as "eoa.cardTypes.Unit")}
              {card.colors.map((color) => (
                <ColorLabel key={color} color={color} />
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
