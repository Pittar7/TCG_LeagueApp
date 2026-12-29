import Link from "next/link";
import { useTranslations } from "next-intl";
import { getGameUi } from "@/games/ui";
import type { CardListItem } from "@/server/cards/filters";
import styles from "./CardTable.module.css";

/**
 * Tabela kart. Na komputerze zwykła tabela z przyklejonym nagłówkiem,
 * na telefonie każdy wiersz to karteczka z etykietami (bez przewijania w bok).
 */
export function CardTable({
  cards,
  gameSlug,
}: {
  cards: readonly CardListItem[];
  gameSlug: string;
}) {
  const t = useTranslations("CardDatabase.columns");
  const g = useTranslations("Games");
  const { ColorLabel } = getGameUi(gameSlug);
  const label = (kind: string, value: string) =>
    g(`${gameSlug}.${kind}.${value}` as "eoa.cardTypes.Unit");

  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">{t("name")}</th>
          <th scope="col">{t("type")}</th>
          <th scope="col">{t("color")}</th>
          <th scope="col">{t("rarity")}</th>
          <th scope="col" className={styles.number}>
            {t("cost")}
          </th>
          <th scope="col">{t("printNumber")}</th>
        </tr>
      </thead>
      <tbody>
        {cards.map((card) => (
          <tr key={card.slug}>
            <th scope="row" className={styles.nameCell}>
              <Link href={`/cards/database/${card.slug}`}>{card.name}</Link>
            </th>
            <td data-label={t("type")}>{label("cardTypes", card.cardType)}</td>
            <td data-label={t("color")}>
              {card.colors.map((color) => (
                <ColorLabel key={color} color={color} />
              ))}
            </td>
            <td data-label={t("rarity")}>{label("rarities", card.rarity)}</td>
            <td data-label={t("cost")} className={styles.number}>
              {card.cost ?? "–"}
            </td>
            <td data-label={t("printNumber")}>{card.printNumber ?? "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
