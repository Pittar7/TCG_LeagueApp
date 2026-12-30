"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import styles from "./Collection.module.css";

/** Wybór zapisanej talii do porównania z kolekcją. Pusta wartość kończy porównanie. */
export function DeckPicker({
  decks,
  current,
  entryId,
}: {
  decks: { id: string; name: string }[];
  current: string | null;
  entryId: string;
}) {
  const t = useTranslations("Collection");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <label className={styles.deckPicker}>
      <span>{t("compareWith")}</span>
      <select
        value={current ?? ""}
        disabled={pending}
        className={styles.deckSelect}
        onChange={(e) => {
          const deck = e.target.value;
          const params = new URLSearchParams({ entry: entryId });
          if (deck) params.set("deck", deck);
          startTransition(() => router.push(`/cards/collection?${params}`, { scroll: false }));
        }}
      >
        <option value="">{t("noCompare")}</option>
        {decks.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
    </label>
  );
}
