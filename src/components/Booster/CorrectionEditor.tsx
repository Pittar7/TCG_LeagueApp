"use client";

import { useTranslations } from "next-intl";
import {
  startTransition,
  useActionState,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { BoosterActionState } from "@/app/cards/boosters/actions";
import { saveCorrectionAction } from "@/app/cards/boosters/extras-actions";
import { Button } from "@/components/Button/Button";
import { CardImage } from "@/components/CardImage/CardImage";
import { normalizeName } from "@/lib/card-list/resolve";
import { checkCount, diffLines, type BoosterCardLine } from "@/server/boosters/rules";
import styles from "./BoosterEditor.module.css";

type Props = {
  boosterId: string;
  mode: "player" | "admin";
  /** Karty dodatku boostera (wyszukiwarka i siatka). */
  cards: { id: string; name: string; image: string | null }[];
  initial: BoosterCardLine[];
  packCount: number;
  boosterSize: { min: number; max: number };
};

/**
 * Poprawka listy kart potwierdzonego boostera: gracz zgłasza pomyłkę, admin poprawia od razu.
 * Ten sam sposób wpisywania co przy dodawaniu (Enter dodaje kartę, siatka, − / +), bez zdjęć.
 */
export function CorrectionEditor({
  boosterId,
  mode,
  cards,
  initial,
  packCount,
  boosterSize,
}: Props) {
  const t = useTranslations("Boosters");
  const ids = useId();
  const [state, dispatch, pending] = useActionState<BoosterActionState, FormData>(
    saveCorrectionAction,
    null,
  );
  const [lines, setLines] = useState<BoosterCardLine[]>(initial);
  const [reason, setReason] = useState("");
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [showGrid, setShowGrid] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const wanted = normalizeName(query);
  const results = useMemo(() => {
    if (wanted.length < 2) return [];
    return cards
      .filter((c) => normalizeName(c.name).includes(wanted))
      .sort(
        (a, b) =>
          Number(!normalizeName(a.name).startsWith(wanted)) -
            Number(!normalizeName(b.name).startsWith(wanted)) || a.name.localeCompare(b.name),
      )
      .slice(0, 8);
  }, [cards, wanted]);

  const total = lines.reduce((s, l) => s + l.count, 0);
  const countState = checkCount(total, packCount, boosterSize);
  const changes = diffLines(initial, lines);
  const canSend =
    !pending &&
    lines.length > 0 &&
    changes.length > 0 &&
    countState !== "too-many" &&
    reason.trim().length >= 3;

  function change(cardId: string, delta: number) {
    setLines((current) => {
      const found = current.find((l) => l.cardId === cardId);
      if (!found) return delta > 0 ? [...current, { cardId, count: delta }] : current;
      return current
        .map((l) => (l.cardId === cardId ? { ...l, count: Math.min(99, l.count + delta) } : l))
        .filter((l) => l.count > 0);
    });
  }

  function addFromSearch(cardId: string) {
    change(cardId, 1);
    setQuery("");
    setHighlight(0);
    searchRef.current?.focus();
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      const card = results[highlight] ?? results[0];
      if (card) addFromSearch(card.id);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((h) => Math.min(h + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    }
  }

  function send() {
    const data = new FormData();
    data.set("id", boosterId);
    data.set("mode", mode);
    data.set("cards", JSON.stringify(lines));
    data.set("reason", reason);
    startTransition(() => dispatch(data));
  }

  return (
    <div className={styles.editor}>
      <p className={styles.note}>{mode === "admin" ? t("correctAdminNote") : t("mistakeNote")}</p>

      <section className={styles.search} aria-labelledby={`${ids}-cards`}>
        <h2 id={`${ids}-cards`} className={styles.heading}>
          {t("stepCards")}
        </h2>
        <label className={styles.field}>
          <span>{t("search")}</span>
          <input
            ref={searchRef}
            type="search"
            className={styles.input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlight(0);
            }}
            onKeyDown={onSearchKey}
            placeholder={t("searchPlaceholder")}
            autoComplete="off"
            enterKeyHint="done"
          />
        </label>
        <ul className={styles.results} aria-label={t("results")}>
          {results.map((card, i) => (
            <li key={card.id}>
              <button
                type="button"
                className={`${styles.result} ${i === highlight ? styles.resultActive : ""}`}
                onClick={() => addFromSearch(card.id)}
              >
                <span>{card.name}</span>
                <span className={styles.add} aria-hidden="true">
                  +1
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={styles.gridToggle}
          aria-expanded={showGrid}
          onClick={() => setShowGrid((v) => !v)}
        >
          {showGrid ? t("hideGrid") : t("showGrid")}
        </button>
      </section>

      {showGrid && (
        <section className={styles.gridSection} aria-label={t("gridLabel")}>
          <ul className={styles.grid}>
            {cards.map((card) => {
              const n = lines.find((l) => l.cardId === card.id)?.count ?? 0;
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    className={styles.gridCard}
                    onClick={() => change(card.id, 1)}
                    aria-label={t("addCard", { name: card.name, count: n })}
                  >
                    <CardImage
                      src={card.image}
                      name={card.name}
                      sizes="(min-width: 64rem) 10rem, 30vw"
                    />
                    {n > 0 && (
                      <span className={styles.badge} aria-hidden="true">
                        {n}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <aside className={styles.side} aria-labelledby={`${ids}-list`}>
        <h2 id={`${ids}-list`} className={styles.heading}>
          {t("listTitle")}
        </h2>
        <ul className={styles.lines}>
          {lines.map((line) => {
            const card = byId.get(line.cardId);
            return (
              <li key={line.cardId} className={styles.line}>
                <span className={styles.lineName}>{card?.name ?? "?"}</span>
                <span className={styles.lineControls}>
                  <button
                    type="button"
                    className={styles.stepButton}
                    onClick={() => change(line.cardId, -1)}
                    aria-label={t("less", { name: card?.name ?? "" })}
                  >
                    −
                  </button>
                  <span className={styles.lineCount}>{line.count}</span>
                  <button
                    type="button"
                    className={styles.stepButton}
                    onClick={() => change(line.cardId, 1)}
                    aria-label={t("more", { name: card?.name ?? "" })}
                  >
                    +
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
        <div className={styles.field}>
          <span>{t("changesTitle")}</span>
          {changes.length === 0 ? (
            <span className={styles.muted}>{t("noChangesYet")}</span>
          ) : (
            <ul className={styles.lines}>
              {changes.map((c) => (
                <li key={c.cardId} className={styles.muted}>
                  {byId.get(c.cardId)?.name ?? "?"}: {c.before} → {c.after} (
                  {c.delta > 0 ? `+${c.delta}` : c.delta})
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={styles.bar}>
          <label className={styles.field}>
            <span>{mode === "admin" ? t("correctReason") : t("mistakeReason")}</span>
            <textarea
              className={styles.input}
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <p className={styles.total} aria-live="polite">
            <strong>{t("total", { total, expected: boosterSize.max * packCount })}</strong>
            {countState === "too-many" && <span className={styles.error}>{t("tooMany")}</span>}
          </p>
          {state?.status === "failed" && (
            <p role="alert" className={styles.error}>
              {t(`errors.${state.code}`)}
            </p>
          )}
          <Button type="button" onClick={send} disabled={!canSend}>
            {pending ? t("sending") : mode === "admin" ? t("correctSave") : t("mistakeSend")}
          </Button>
        </div>
      </aside>
    </div>
  );
}
