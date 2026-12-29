"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useMemo, useState, type ChangeEvent } from "react";
import {
  saveStarterAction,
  setStarterArchivedAction,
  type StarterActionState,
} from "@/app/admin/starters/actions";
import { Button } from "@/components/Button/Button";
import { CardImage } from "@/components/CardImage/CardImage";
import { parseCardList, type ParseProblem } from "@/lib/card-list/parse";
import {
  normalizeName,
  resolveCardList,
  totalCount,
  type UnknownLine,
} from "@/lib/card-list/resolve";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./StarterEditor.module.css";

export type EditorCard = { id: string; name: string; image: string | null };

type Entry = { cardId: string; count: number };

type Initial = {
  id?: string;
  kind: "official" | "custom";
  shopId: string | null;
  shopName: string | null;
  name: string;
  description: string;
  archived: boolean;
  cards: Entry[];
};

type Props = {
  cards: EditorCard[];
  printings: Record<string, string>;
  /** Karty oznaczone w danych jako startowe (podpowiedź z bazy). */
  suggestions: string[];
  starterSize: number;
  shops: { id: string; name: string }[];
  readOnly: boolean;
  saved: boolean;
  initial: Initial;
};

/** Wynik ostatniego wklejenia: co dodano, czego nie rozpoznano, co pominięto. */
type PasteResult = {
  added: number;
  unknown: UnknownLine[];
  problems: ParseProblem[];
  sideboardSkipped: number;
  withoutCount: number;
};

const MAX_COUNT = 99;

/**
 * Edytor talii startowej. Karty można dodawać na trzy sposoby, w dowolnej kolejności:
 * wklejenie listy lub pliku, podpowiedź z bazy i wyszukiwarka. Rozpoznawanie działa
 * w przeglądarce (te same funkcje co na serwerze), a serwer sprawdza wszystko jeszcze raz przy zapisie.
 */
export function StarterEditor(props: Props) {
  const t = useTranslations("Starters");
  const ids = useId();
  const { initial, readOnly } = props;
  const byId = useMemo(() => new Map(props.cards.map((c) => [c.id, c])), [props.cards]);
  const index = useMemo(
    () => ({ cards: props.cards, printings: props.printings }),
    [props.cards, props.printings],
  );

  const [entries, setEntries] = useState<Entry[]>(initial.cards);
  const [paste, setPaste] = useState("");
  const [result, setResult] = useState<PasteResult | null>(null);
  const [query, setQuery] = useState("");
  const [confirmSize, setConfirmSize] = useState(false);
  const [saveState, save, saving] = useActionState<StarterActionState, FormData>(
    saveStarterAction,
    null,
  );
  const [archiveState, archive, archiving] = useActionState<StarterActionState, FormData>(
    setStarterArchivedAction,
    null,
  );

  const total = totalCount(entries);
  const sizeMismatch = total !== props.starterSize;
  const sorted = [...entries].sort((a, b) =>
    (byId.get(a.cardId)?.name ?? "").localeCompare(byId.get(b.cardId)?.name ?? ""),
  );

  // --- Zmiany składu -------------------------------------------------------------
  function add(list: Entry[], replace = false) {
    setEntries((current) => {
      const next = new Map((replace ? [] : current).map((e) => [e.cardId, e.count]));
      for (const { cardId, count } of list) {
        next.set(cardId, Math.min(MAX_COUNT, (next.get(cardId) ?? 0) + count));
      }
      return [...next].map(([cardId, count]) => ({ cardId, count }));
    });
  }

  function setCount(cardId: string, count: number) {
    setEntries((current) =>
      count <= 0
        ? current.filter((e) => e.cardId !== cardId)
        : current.map((e) =>
            e.cardId === cardId ? { ...e, count: Math.min(MAX_COUNT, count) } : e,
          ),
    );
  }

  function applyPaste(replace: boolean) {
    const parsed = parseCardList(paste);
    const resolved = resolveCardList(parsed, index);
    add(resolved.main, replace);
    setResult({
      added: totalCount(resolved.main),
      // Nierozpoznane z sideboardu też pomijamy: starter nie ma sideboardu.
      unknown: resolved.unknown.filter((u) => u.section === "main"),
      problems: parsed.problems,
      sideboardSkipped: parsed.lines
        .filter((l) => l.section === "sideboard")
        .reduce((s, l) => s + l.count, 0),
      withoutCount: resolved.withoutCount,
    });
    setPaste("");
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) setPaste(await file.text());
    event.target.value = "";
  }

  function pickSuggestion(line: UnknownLine, cardId: string) {
    add([{ cardId, count: line.count }]);
    setResult((r) => r && { ...r, unknown: r.unknown.filter((u) => u !== line) });
  }

  const wanted = normalizeName(query);
  const searchResults =
    wanted.length >= 2
      ? props.cards.filter((c) => normalizeName(c.name).includes(wanted)).slice(0, 8)
      : [];
  const missingSuggestions = props.suggestions.filter(
    (id) => !entries.some((e) => e.cardId === id),
  );

  const errorText = (state: StarterActionState) =>
    state?.status === "failed" ? t(`errors.${state.code}`) : null;

  // --- Widok ---------------------------------------------------------------------
  const composition = (
    <section className={styles.panel} aria-labelledby={`${ids}-composition`}>
      <div className={styles.panelHead}>
        <h2 id={`${ids}-composition`} className={styles.panelTitle}>
          {t("composition")}
        </h2>
        <p className={sizeMismatch ? styles.totalWarning : styles.total} aria-live="polite">
          {t("total", { total, size: props.starterSize })}
        </p>
      </div>
      {sizeMismatch && entries.length > 0 && (
        <p className={styles.warningText}>{t("sizeWarningLong", { size: props.starterSize })}</p>
      )}
      {entries.length === 0 ? (
        <p className={styles.muted}>{t("compositionEmpty")}</p>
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
                {readOnly ? (
                  <span className={styles.count}>× {entry.count}</span>
                ) : (
                  <span className={styles.stepper}>
                    <button
                      type="button"
                      className={styles.stepButton}
                      onClick={() => setCount(entry.cardId, entry.count - 1)}
                      aria-label={t("less", { name })}
                    >
                      −
                    </button>
                    <span className={styles.count} aria-label={t("countOf", { name })}>
                      {entry.count}
                    </span>
                    <button
                      type="button"
                      className={styles.stepButton}
                      onClick={() => setCount(entry.cardId, entry.count + 1)}
                      aria-label={t("more", { name })}
                    >
                      +
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  if (readOnly) {
    return (
      <div className={styles.editor}>
        <p className={styles.notice}>{t("readOnlyNotice")}</p>
        <h2 className={styles.readOnlyName}>{initial.name}</h2>
        {initial.description && <p>{initial.description}</p>}
        {composition}
      </div>
    );
  }

  return (
    <div className={styles.editor}>
      {props.saved && !saveState && (
        <p role="status" className={styles.success}>
          {t("saved")}
        </p>
      )}
      {initial.archived && <p className={styles.notice}>{t("archivedNotice")}</p>}

      <form onSubmit={keepFormValues(save)} className={styles.form} id={`${ids}-form`}>
        <input type="hidden" name="id" value={initial.id ?? ""} />
        <input type="hidden" name="kind" value={initial.kind} />
        <input type="hidden" name="cards" value={JSON.stringify(entries)} />

        <p className={styles.kind}>
          {initial.kind === "official" ? t("kindOfficial") : t("kindCustom")}
        </p>
        <label className={styles.field}>
          <span>{t("name")}</span>
          <input
            name="name"
            defaultValue={initial.name}
            required
            minLength={2}
            maxLength={80}
            className={styles.input}
            placeholder={t("namePlaceholder")}
          />
        </label>
        <label className={styles.field}>
          <span>{t("description")}</span>
          <input
            name="description"
            defaultValue={initial.description}
            maxLength={500}
            className={styles.input}
            placeholder={t("descriptionPlaceholder")}
          />
        </label>
        {initial.kind === "custom" &&
          (initial.id ? (
            <p className={styles.muted}>{t("shopFixed", { shop: initial.shopName ?? "" })}</p>
          ) : props.shops.length > 1 ? (
            <label className={styles.field}>
              <span>{t("shop")}</span>
              <select name="shopId" defaultValue={initial.shopId ?? ""} className={styles.input}>
                {props.shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <input type="hidden" name="shopId" value={initial.shopId ?? ""} />
              <p className={styles.muted}>{t("shopFixed", { shop: props.shops[0]?.name ?? "" })}</p>
            </>
          ))}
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
            {entries.length > 0 && (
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
              {result.withoutCount > 0 && (
                <p className={styles.warningText}>
                  {t("withoutCount", { count: result.withoutCount })}
                </p>
              )}
              {result.sideboardSkipped > 0 && (
                <p className={styles.muted}>
                  {t("sideboardSkipped", { count: result.sideboardSkipped })}
                </p>
              )}
              {result.problems.map((p) => (
                <p key={p.line} className={styles.warningText}>
                  {t(`problems.${p.code}`, { line: p.line, text: p.text })}
                </p>
              ))}
              {result.unknown.length > 0 && (
                <div className={styles.unknown}>
                  <p className={styles.warningText}>
                    {t("unknownTitle", { count: result.unknown.length })}
                  </p>
                  <ul className={styles.unknownList}>
                    {result.unknown.map((u) => (
                      <li key={`${u.line}-${u.name}`}>
                        <span>
                          {u.count} × {u.name}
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
                          <span className={styles.muted}> {t("noSuggestion")}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {missingSuggestions.length > 0 && (
            <div className={styles.block}>
              <p className={styles.hint}>
                {t("suggestionsText", { count: missingSuggestions.length })}
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => add(missingSuggestions.map((cardId) => ({ cardId, count: 1 })))}
              >
                {t("suggestionsButton")}
              </Button>
            </div>
          )}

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
                  <span className={styles.cardName}>{card.name}</span>
                  <button
                    type="button"
                    className={styles.stepButton}
                    onClick={() => add([{ cardId: card.id, count: 1 }])}
                    aria-label={t("addOne", { name: card.name })}
                  >
                    +
                  </button>
                </li>
              ))}
            </ul>
          )}
          {wanted.length >= 2 && searchResults.length === 0 && (
            <p className={styles.muted}>{t("searchEmpty")}</p>
          )}
        </section>

        {composition}
      </div>

      {/* Pasek zapisu przyklejony do dołu ekranu: suma i „Zapisz” zawsze pod ręką */}
      <div className={styles.saveBar}>
        <p className={sizeMismatch ? styles.totalWarning : styles.total}>
          {t("total", { total, size: props.starterSize })}
        </p>
        {sizeMismatch && entries.length > 0 && (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={confirmSize}
              onChange={(e) => setConfirmSize(e.target.checked)}
            />
            <span>{t("confirmSize", { total, size: props.starterSize })}</span>
          </label>
        )}
        <Button
          type="submit"
          form={`${ids}-form`}
          disabled={saving || entries.length === 0 || (sizeMismatch && !confirmSize)}
        >
          {saving ? t("saving") : t("save")}
        </Button>
        {errorText(saveState) && (
          <p role="alert" className={styles.error}>
            {errorText(saveState)}
          </p>
        )}
      </div>

      {initial.id && (
        <form action={archive} className={styles.archiveForm}>
          <input type="hidden" name="id" value={initial.id} />
          <input type="hidden" name="archived" value={initial.archived ? "false" : "true"} />
          <p className={styles.muted}>{initial.archived ? t("restoreText") : t("archiveText")}</p>
          <div>
            <Button type="submit" size="sm" variant="secondary" disabled={archiving}>
              {initial.archived ? t("restore") : t("archive")}
            </Button>
          </div>
          {archiveState?.status === "archived" && <p role="status">{t("archivedDone")}</p>}
          {archiveState?.status === "restored" && <p role="status">{t("restoredDone")}</p>}
          {errorText(archiveState) && (
            <p role="alert" className={styles.error}>
              {errorText(archiveState)}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
