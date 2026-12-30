import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SectionIntro } from "@/components/SectionIntro/SectionIntro";
import { getDb } from "@/db";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { deckTotals } from "@/server/decks/compare";
import { listDecks } from "@/server/decks/service";
import sectionStyles from "../section.module.css";
import styles from "./page.module.css";

const GAME_SLUG = "eoa";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("decks") };
}

export default async function DecksPage() {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");
  const d = await getTranslations("Decks");
  return (
    <section aria-label={nav("decks")} className={sectionStyles.section}>
      <SectionIntro>{t("intro.decks")}</SectionIntro>
      <Suspense fallback={<p>{d("loading")}</p>}>
        <DeckList />
      </Suspense>
    </section>
  );
}

async function DeckList() {
  await connection();
  const t = await getTranslations("Decks");
  const format = await getFormatter();
  const user = await getCurrentUser();
  if (!user) {
    return (
      <p className={styles.notice}>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>
    );
  }
  const decks = await listDecks(getDb(), user.profileId, GAME_SLUG);

  return (
    <div className={styles.screen}>
      <div>
        <Link href="/cards/decks/new" className={styles.add}>
          {t("add")}
        </Link>
      </div>
      {decks.length === 0 ? (
        <p className={styles.muted}>{t("none")}</p>
      ) : (
        <ul className={styles.list}>
          {decks.map((deck) => {
            const totals = deckTotals(deck.lines);
            return (
              <li key={deck.id} className={styles.item}>
                <Link href={`/cards/decks/${deck.id}`} className={styles.name}>
                  {deck.name}
                </Link>
                <span className={styles.muted}>
                  {t("totals", totals)} · {format.dateTime(deck.updatedAt, { dateStyle: "medium" })}
                </span>
                {deck.notes && <span className={styles.muted}>{deck.notes}</span>}
                <Link href={`/cards/collection?deck=${deck.id}`} className={styles.compare}>
                  {t("compareLink")}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
