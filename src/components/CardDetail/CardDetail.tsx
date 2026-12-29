import { useTranslations } from "next-intl";
import { CardAdminPanel, type AdminField } from "@/components/CardAdmin/CardAdminPanel";
import { getGameUi } from "@/games/ui";
import type { CardPageData } from "@/server/cards/queries";
import { groupByImage } from "./groupPrintings";
import { PrintingGallery } from "./PrintingGallery";
import styles from "./CardDetail.module.css";

type Props = {
  card: CardPageData;
  gameSlug: string;
  /** Pola do poprawki: tylko dla admina. Bez nich narzędzia admina się nie pokazują. */
  adminFields?: AdminField[];
};

/** Strona karty: grafika, dane karty z nazwami z gry, dodatki i (dla admina) narzędzia poprawek. */
export function CardDetail({ card, gameSlug, adminFields }: Props) {
  const t = useTranslations("CardDatabase.card");
  const g = useTranslations("Games");
  const { AbilityText, CardStats, ColorLabel } = getGameUi(gameSlug);
  const label = (kind: string, value: string) => {
    const key = `${gameSlug}.${kind}.${value}` as "eoa.cardTypes.Unit";
    return g.has(key) ? g(key) : value;
  };
  const fieldName = (key: string) => {
    const k = `${gameSlug}.fields.${key}` as "eoa.fields.cost";
    return g.has(k) ? g(k) : key;
  };

  const subtypes = Array.isArray(card.attributes.subtypes)
    ? (card.attributes.subtypes as string[])
    : [];
  const renowned = card.attributes.renowned === true;
  const artists = [...new Set(card.printings.map((p) => p.artist).filter(Boolean))];

  // Wersje z tą samą grafiką (np. zwykła i foil) to jedna miniatura.
  const gallery = groupByImage(card.printings).map((group) => ({
    key: group.key,
    imageUrl: group.imageUrl,
    imageLargeUrl: group.imageLargeUrl,
    label: group.printings
      .map((p) =>
        [
          p.setName,
          p.printNumber,
          label("finishes", p.finish),
          p.variant !== "normal" ? label("variants", p.variant) : null,
        ]
          .filter(Boolean)
          .join(" · "),
      )
      .join("; "),
    missing: group.printings.every((p) => p.status === "missing"),
  }));

  // Dodatki: dodatek, numer i wykończenia, np. „Imperion 1st Ed (IMP) · IMP033 · Standard, Foil”.
  const expansions = [
    ...Map.groupBy(card.printings, (p) => `${p.setCode}|${p.printNumber}|${p.variant}`).values(),
  ].map((list) => {
    const p = list[0];
    const finishes = [...new Set(list.map((x) => label("finishes", x.finish)))].join(", ");
    const variant = p.variant !== "normal" ? ` · ${label("variants", p.variant)}` : "";
    return {
      key: `${p.setCode}|${p.printNumber}|${p.variant}`,
      text: `${p.setName} (${p.setCode}) · ${p.printNumber}${variant} · ${finishes}`,
    };
  });

  return (
    <article className={styles.card}>
      <PrintingGallery name={card.name} printings={gallery} />

      <div className={styles.info}>
        <header className={styles.header}>
          {/* h2: nagłówkiem strony (h1) jest „Karty” z układu sekcji */}
          <h2 className={styles.name}>{card.name}</h2>
          <p className={styles.typeLine}>
            {label("cardTypes", card.cardType)}
            {subtypes.length > 0 && ` · ${subtypes.join(", ")}`}
          </p>
          <div className={styles.badges}>
            {card.status === "missing" && <p className={styles.missing}>{t("missingCard")}</p>}
            {card.hidden && <p className={styles.missing}>{t("hiddenCard")}</p>}
          </div>
        </header>

        <dl className={styles.facts}>
          <div>
            <dt>{fieldName("colors")}</dt>
            <dd>
              {card.colors.map((c) => (
                <ColorLabel key={c} color={c} />
              ))}
            </dd>
          </div>
          <div>
            <dt>{fieldName("rarity")}</dt>
            <dd>{label("rarities", card.rarity)}</dd>
          </div>
          {renowned && (
            <div>
              <dt>{fieldName("attributes.renowned")}</dt>
              <dd>{t("yes")}</dd>
            </div>
          )}
        </dl>

        <CardStats cost={card.cost} attributes={card.attributes} />

        {card.rulesText && (
          <section className={styles.section} aria-labelledby="card-ability">
            <h3 id="card-ability" className={styles.sectionTitle}>
              {fieldName("rulesText")}
            </h3>
            <AbilityText text={card.rulesText} />
          </section>
        )}

        {card.flavorText && (
          <section className={styles.flavorBox} aria-labelledby="card-flavor">
            <h3 id="card-flavor" className={styles.sectionTitle}>
              {fieldName("flavorText")}
            </h3>
            <blockquote className={styles.flavor}>{card.flavorText}</blockquote>
          </section>
        )}

        <section aria-labelledby="card-expansions" className={styles.expansions}>
          <h3 id="card-expansions" className={styles.sectionTitle}>
            {t("expansions")}
          </h3>
          <ul className={styles.expansionList}>
            {expansions.map((e) => (
              <li key={e.key}>{e.text}</li>
            ))}
          </ul>
        </section>

        {artists.length > 0 && (
          <p className={styles.artist}>
            {t("artist", { count: artists.length })}:{" "}
            {artists.map((a) => a.replaceAll("|", ", ")).join("; ")}
          </p>
        )}

        {card.correctedFields.length > 0 && (
          <p className={styles.corrected}>
            {t("corrected", { fields: card.correctedFields.map(fieldName).join(", ") })}
          </p>
        )}

        {adminFields && (
          <CardAdminPanel cardName={card.name} hidden={card.hidden} fields={adminFields} />
        )}
      </div>
    </article>
  );
}
