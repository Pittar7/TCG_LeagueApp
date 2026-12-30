import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CardImage } from "@/components/CardImage/CardImage";
import { getGameUi } from "@/games/ui";
import type { CardListItem } from "@/server/cards/filters";
import styles from "./CardGrid.module.css";

/**
 * Siatka grafik kart. Każdy kafelek prowadzi do strony karty.
 * W Kolekcji kafelek ma znaczek z liczbą sztuk (badge), a brakujące karty są wyszarzone (dimmed).
 */
export function CardGrid({
  cards,
  gameSlug,
  badge,
  dimmed,
}: {
  cards: readonly CardListItem[];
  gameSlug: string;
  badge?: (card: CardListItem) => ReactNode;
  dimmed?: (card: CardListItem) => boolean;
}) {
  const t = useTranslations("Games");
  const { ColorLabel } = getGameUi(gameSlug);

  return (
    <ul className={styles.grid}>
      {cards.map((card, index) => (
        <li key={card.slug}>
          <Link
            href={`/cards/database/${card.slug}`}
            className={`${styles.tile} ${dimmed?.(card) ? styles.dimmed : ""}`}
          >
            <span className={styles.imageWrap}>
              <CardImage
                src={card.imageUrl}
                name={card.name}
                sizes="(min-width: 64rem) 14rem, (min-width: 40rem) 30vw, 46vw"
                priority={index < 6}
              />
              {badge?.(card)}
            </span>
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
