import { useTranslations } from "next-intl";
import { getGameUi } from "@/games/ui";
import type { CardPageData } from "@/server/cards/queries";
import { PrintingGallery } from "./PrintingGallery";
import styles from "./CardDetail.module.css";

/** Strona karty: grafika z wydaniami i wszystkie dane karty. */
export function CardDetail({ card, gameSlug }: { card: CardPageData; gameSlug: string }) {
  const t = useTranslations("CardDatabase.card");
  const g = useTranslations("Games");
  const { AbilityText, CardStats, ColorLabel } = getGameUi(gameSlug);
  const label = (kind: string, value: string) => {
    const key = `${gameSlug}.${kind}.${value}` as "eoa.cardTypes.Unit";
    return g.has(key) ? g(key) : value;
  };

  const subtypes = Array.isArray(card.attributes.subtypes)
    ? (card.attributes.subtypes as string[])
    : [];
  const renowned = card.attributes.renowned === true;
  const artists = [...new Set(card.printings.map((p) => p.artist).filter(Boolean))];

  const printings = card.printings.map((p) => ({
    key: p.key,
    imageUrl: p.imageUrl,
    imageLargeUrl: p.imageLargeUrl,
    label: [
      p.setName,
      p.printNumber,
      label("finishes", p.finish),
      p.variant !== "normal" ? label("variants", p.variant) : null,
    ]
      .filter(Boolean)
      .join(" · "),
    missing: p.status === "missing",
  }));

  return (
    <article className={styles.card}>
      <PrintingGallery name={card.name} printings={printings} />

      <div className={styles.info}>
        <header className={styles.header}>
          {/* h2: nagłówkiem strony (h1) jest „Karty” z układu sekcji */}
          <h2 className={styles.name}>{card.name}</h2>
          <p className={styles.typeLine}>
            {label("cardTypes", card.cardType)}
            {subtypes.length > 0 && ` · ${subtypes.join(", ")}`}
          </p>
          {card.status === "missing" && <p className={styles.missing}>{t("missingCard")}</p>}
        </header>

        <dl className={styles.facts}>
          <div>
            <dt>{t("color")}</dt>
            <dd>
              {card.colors.map((c) => (
                <ColorLabel key={c} color={c} />
              ))}
            </dd>
          </div>
          <div>
            <dt>{t("rarity")}</dt>
            <dd>{label("rarities", card.rarity)}</dd>
          </div>
          {renowned && (
            <div>
              <dt>{t("renowned")}</dt>
              <dd>{t("yes")}</dd>
            </div>
          )}
        </dl>

        <CardStats cost={card.cost} attributes={card.attributes} />

        {card.rulesText && (
          <section className={styles.section} aria-labelledby="card-ability">
            <h3 id="card-ability" className={styles.sectionTitle}>
              {t("ability")}
            </h3>
            <AbilityText text={card.rulesText} />
          </section>
        )}

        {card.flavorText && <blockquote className={styles.flavor}>{card.flavorText}</blockquote>}

        {artists.length > 0 && (
          <p className={styles.artist}>
            {t("artist", { count: artists.length })}:{" "}
            {artists.map((a) => a.replaceAll("|", ", ")).join("; ")}
          </p>
        )}
      </div>
    </article>
  );
}
