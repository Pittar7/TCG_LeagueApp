"use client";

import { useTranslations } from "next-intl";
import { useRef, type MouseEvent } from "react";
import { CardImage } from "@/components/CardImage/CardImage";
import type { CatalogCard } from "@/games/types";
import { getGameUi } from "@/games/ui";
import styles from "./CardPreviewButton.module.css";

type Props = {
  card: CatalogCard;
  imageUrl: string | null;
  gameSlug: string;
  /** Opisy wersji karty z importu, np. „Imperion · IMP087 · Foil”. */
  versions?: string[];
  /** Tekst przycisku, np. nazwa karty z typem. */
  children: string;
};

/** Nazwa karty jako przycisk, który otwiera okno z grafiką i danymi karty ze źródła. */
export function CardPreviewButton({ card, imageUrl, gameSlug, versions = [], children }: Props) {
  const t = useTranslations("CardImport");
  const g = useTranslations("Games");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { AbilityText, CardStats, ColorLabel } = getGameUi(gameSlug);
  const typeKey = `${gameSlug}.cardTypes.${card.cardType}` as "eoa.cardTypes.Unit";
  const rarityKey = `${gameSlug}.rarities.${card.rarity}` as "eoa.rarities.Common";

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
      >
        {children}
      </button>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-label={t("previewCard", { name: card.name })}
        onClick={closeOnBackdrop}
      >
        <div className={styles.content}>
          <div className={styles.image}>
            <CardImage src={imageUrl} name={card.name} sizes="(min-width: 40rem) 16rem, 70vw" />
          </div>
          <div className={styles.info}>
            <p className={styles.name}>{card.name}</p>
            <p className={styles.meta}>
              {g.has(typeKey) ? g(typeKey) : card.cardType} ·{" "}
              {g.has(rarityKey) ? g(rarityKey) : card.rarity}
            </p>
            <p className={styles.colors}>
              {card.colors.map((c) => (
                <ColorLabel key={c} color={c} />
              ))}
            </p>
            <CardStats cost={card.cost} attributes={card.attributes} />
            <AbilityText text={card.rulesText} />
            {versions.length > 0 && (
              <div>
                <p className={styles.versionsTitle}>{t("versions", { count: versions.length })}</p>
                <ul className={styles.versions}>
                  {versions.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <button type="button" className={styles.close} onClick={() => dialogRef.current?.close()}>
            {t("closePreview")}
          </button>
        </div>
      </dialog>
    </>
  );
}
