"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useMemo, useState, type ChangeEvent } from "react";
import {
  copyDeckAction,
  deleteDeckAction,
  saveDeckAction,
  type DeckActionState,
} from "@/app/cards/decks/actions";
import { Button } from "@/components/Button/Button";
import { CardImage } from "@/components/CardImage/CardImage";
import { keepFormValues } from "@/lib/keep-form-values";
import { parseCardList, type ParseProblem, type Section } from "@/lib/card-list/parse";
import {
  normalizeName,
  resolveCardList,
  totalCount,
  type UnknownLine,
} from "@/lib/card-list/resolve";
import styles from "./DeckEditor.module.css";

export type EditorCard = { id: string; name: string; image: string | null };
type Entry = { cardId: string; count: number };
type Composition = Record<Section, Entry[]>;

type Props = {
  cards: EditorCard[];
  printings: Record<string, string>;
  saved: boolean;
  initial: { id?: string; name: string; notes: string } & Composition;
};

type PasteResult = { added: number; unknown: UnknownLine[]; problems: ParseProblem[] };

const MAX_COUNT = 99;
const SECTIONS: Section[] = ["main", "sideboard"];

/**
 * Edytor talii gracza: talia główna i sideboard. Karty z wklejonej listy albo pliku
 * (astraset.pro, astrabook.net, oficjalny deckbuilder) i z wyszukiwarki.
 */
export function DeckEditor({ cards, printings, saved, initial }: Props) {
  const t = useTranslations("Decks");
  const ids = useId();
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const index = useMemo(() => ({ cards, printings }), [cards, printings]);

  const [deck, setDeck] = useState<Composition>({
    main: initial.main,
    sideboard: initial.sideboard,
  });
  const [paste, setPaste] = useState("");
  const [result, setResult] = useState<PasteResult | null>(null);
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<Section>("main");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveState, save, saving] = useActionState<DeckActionState, FormData>(saveDeckAction, null);
  const [copyState, copy, copying] = useActionState<DeckActionState, FormData>(
    copyDeckAction,
    null,
  );
  const [deleteState, remove, deleting] = useActionState<DeckActionState, FormData>(
    deleteDeckAction,
    null,
  );

  const totals = { main: totalCount(deck.main), sideboard: totalCount(deck.sideboard) };
  const empty = deck.main.length === 0 && deck.sideboard.length === 0;

  function add(section: Section, list: Entry[], replace = false) {
    setDeck((current) => {
      const next = new Map((replace ? [] : current[section]).map((e) => [e.cardId, e.count]));
      for (const { cardId, count } of list) {
        next.set(cardId, Math.min(MAX_COUNT, (next.get(cardId) ?? 0) + count));
      }
      return { ...current, [section]: [...next].map(([cardId, count]) => ({ cardId, count })) };
    });
  }

  function setCount(section: Section, cardId: string, count: number) {
    setDeck((current) => ({
      ...current,
      [section]:
        count <= 0
          ? current[section].filter((e) => e.cardId !== cardId)
          : current[section].map((e) =>
              e.cardId === cardId ? { ...e, count: Math.min(MAX_COUNT, count) } : e,
            ),
    }));
  }

  function applyPaste(replace: boolean) {
    const parsed = parseCardList(paste);
    const resolved = resolveCardList(parsed, index);
    add("main", resolved.main, replace);
    add("sideboard", resolved.sideboard, replace);
    setResult({
      added: totalCount(resolved.main) + totalCount(resolved.sideboard),
      unknown: resolved.unknown,
      problems: parsed.problems,
    });
    setPaste("");
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) setPaste(await file.text());
    event.target.value = "";
  }

  function pickSuggestion(line: UnknownLine, cardId: string) {
    add(line.section, [{ cardId, count: line.count }]);
    setResult((r) => r && { ...r, unknown: r.unknown.filter((u) => u !== line) });
  }

  const wanted = normalizeName(query);
  const searchResults =
    wanted.length >= 2
      ? cards.filter((c) => normalizeName(c.name).includes(wanted)).slice(0, 8)
      : [];
  const error = (state: DeckActionState) =>
    state?.status === "failed" ? t(`errors.${state.code}`) : null;

  return (
    <div className={styles.editor}>
      {saved && !saveState && (
        <p role="status" className={styles.success}>
          {t("saved")}
        </p>
      )}

      <form onSubmit={keepFormValues(save)} id={`${ids}-form`} className={styles.form}>
        <input type="hidden" name="id" value={initial.id ?? ""} />
        <input type="hidden" name="main" value={JSON.stringify(deck.main)} />
        <input type="hidden" name="sideboard" value={JSON.stringify(deck.sideboard)} />
        <label className={styles.field}>
          <span>{t("name")}</span>
          <input
            name="name"
            defaultValue={initial.name}
            required
            maxLength={80}
            className={styles.input}
            placeholder={t("namePlaceholder")}
          />
        </label>
        <label className={styles.field}>
          <span>{t("notes")}</span>
          <input
            name="notes"
            defaultValue={initial.notes}
            maxLength={2000}
            className={styles.input}
            placeholder={t("notesPlaceholder")}
          />
        </label>
      </form>

      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby={`${ids}-add`}>
          <h2 id={`${ids}-add`} className={styles.panelTitle}>
            {t("addCards")}
          </h2>
          <label className={styles.field}>
            <span>{t("pasteLabel")}</span>
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={6}
              className={styles.textarea}
              placeholder={t("pastePlaceholder")}
            />
          </label>
          <p className={styles.hint}>{t("pasteHint")}</p>
          <div className={styles.actions}>
            <Button size="sm" onClick={() => applyPaste(false)} disabled={!paste.trim()}>
              {t("pasteAdd")}
            </Button>
            {!empty && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => applyPaste(true)}
                disabled={!paste.trim()}
              >
                {t("pasteReplace")}
              </Button>
            )}
            <label className={styles.fileButton}>
              {t("loadFile")}
              <input
                type="file"
                accept=".txt,.csv,.json,text/plain,text/csv,application/json"
                onChange={readFile}
                className={styles.fileInput}
              />
            </label>
          </div>

          {result && (
            <div className={styles.result} role="status">
              <p>{t("pasteResult", { count: result.added })}</p>
              {result.problems.map((p) => (
                <p key={p.line} className={styles.warning}>
                  {t(`problems.${p.code}`, { line: p.line, text: p.text })}
                </p>
              ))}
              {result.unknown.length > 0 && (
                <>
                  <p className={styles.warning}>
                    {t("unknownTitle", { count: result.unknown.length })}
                  </p>
                  <ul className={styles.unknownList}>
                    {result.unknown.map((u) => (
                      <li key={`${u.section}-${u.line}-${u.name}`}>
                        <span>
                          {u.count} × {u.name}
                          {u.section === "sideboard" && " (SB)"}
                        </span>
                        {u.suggestions.length > 0 ? (
                          <span className={styles.suggestions}>
                            {t("didYouMean")}
                            {u.suggestions.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                className={styles.suggestion}
                                onClick={() => pickSuggestion(u, s.id)}
                              >
                                {s.name}
                              </button>
                            ))}
                          </span>
                        ) : (
                          <span className={styles.hint}> {t("noSuggestion")}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          <fieldset className={styles.target}>
            <legend>{t("addTo")}</legend>
            {SECTIONS.map((s) => (
              <label key={s} className={styles.radio}>
                <input type="radio" checked={target === s} onChange={() => setTarget(s)} />
                <span>{t(`sections.${s}`)}</span>
              </label>
            ))}
          </fieldset>
          <label className={styles.field}>
            <span>{t("search")}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={styles.input}
              placeholder={t("searchPlaceholder")}
            />
          </label>
          {searchResults.length > 0 && (
            <ul className={styles.searchList}>
              {searchResults.map((card) => (
                <li key={card.id} className={styles.searchRow}>
                  <span>{card.name}</span>
                  <button
                    type="button"
                    className={styles.stepButton}
                    onClick={() => add(target, [{ cardId: card.id, count: 1 }])}
                    aria-label={t("addOne", { name: card.name, section: t(`sections.${target}`) })}
                  >
                    +
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className={styles.lists}>
          {SECTIONS.map((section) => {
            const sorted = [...deck[section]].sort((a, b) =>
              (byId.get(a.cardId)?.name ?? "").localeCompare(byId.get(b.cardId)?.name ?? ""),
            );
            return (
              <section key={section} className={styles.panel} aria-labelledby={`${ids}-${section}`}>
                <h2 id={`${ids}-${section}`} className={styles.panelTitle}>
                  {t(`sections.${section}`)} <span className={styles.count}>{totals[section]}</span>
                </h2>
                {sorted.length === 0 ? (
                  <p className={styles.hint}>{t("sectionEmpty")}</p>
                ) : (
                  <ul className={styles.cards}>
                    {sorted.map((entry) => {
                      const card = byId.get(entry.cardId);
                      const name = card?.name ?? entry.cardId;
                      return (
                        <li key={entry.cardId} className={styles.cardRow}>
                          <span className={styles.thumb}>
                            <CardImage src={card?.image ?? null} name={name} sizes="3rem" />
                          </span>
                          <span className={styles.cardName}>{name}</span>
                          <span className={styles.stepper}>
                            <button
                              type="button"
                              className={styles.stepButton}
                              onClick={() => setCount(section, entry.cardId, entry.count - 1)}
                              aria-label={t("less", { name })}
                            >
                              −
                            </button>
                            <span className={styles.countValue}>{entry.count}</span>
                            <button
                              type="button"
                              className={styles.stepButton}
                              onClick={() => setCount(section, entry.cardId, entry.count + 1)}
                              aria-label={t("more", { name })}
                            >
                              +
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>

      <div className={styles.saveBar}>
        <p className={styles.totals}>{t("totals", totals)}</p>
        <Button type="submit" form={`${ids}-form`} disabled={saving || empty}>
          {saving ? t("saving") : t("save")}
        </Button>
        {error(saveState) && (
          <p role="alert" className={styles.error}>
            {error(saveState)}
          </p>
        )}
      </div>

      {initial.id && (
        <div className={styles.manage}>
          <form onSubmit={keepFormValues(copy)}>
            <input type="hidden" name="id" value={initial.id} />
            <Button type="submit" size="sm" variant="secondary" disabled={copying}>
              {t("copy")}
            </Button>
          </form>
          {confirmDelete ? (
            <form onSubmit={keepFormValues(remove)} className={styles.confirm}>
              <input type="hidden" name="id" value={initial.id} />
              <p>{t("deleteConfirmText")}</p>
              <Button type="submit" size="sm" variant="danger" disabled={deleting}>
                {t("deleteConfirm")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                {t("cancel")}
              </Button>
            </form>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}>
              {t("delete")}
            </Button>
          )}
          {(error(copyState) || error(deleteState)) && (
            <p role="alert" className={styles.error}>
              {error(copyState) ?? error(deleteState)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
