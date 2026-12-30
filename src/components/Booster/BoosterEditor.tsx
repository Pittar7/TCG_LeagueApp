"use client";

import { useTranslations } from "next-intl";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import {
  addBoosterByAdminAction,
  saveBoosterAction,
  type BoosterActionState,
} from "@/app/cards/boosters/actions";
import { Button } from "@/components/Button/Button";
import { CardImage } from "@/components/CardImage/CardImage";
import { compressPhoto } from "@/lib/compress-photo";
import { boosterDraftKey, deleteDraft, loadDraft, saveDraft } from "@/lib/draft-store";
import { normalizeName } from "@/lib/card-list/resolve";
import { REASON_TYPES, adminCheck, type Period, type ReasonType } from "@/server/boosters/periods";
import { MAX_PACKS, MAX_PHOTOS, checkCount, type BoosterCardLine } from "@/server/boosters/rules";
import styles from "./BoosterEditor.module.css";

export type EditorSeason = {
  entryId: string;
  label: string;
  boosterSize: { min: number; max: number };
  sets: { id: string; code: string; name: string }[];
  /** Licznik gracza i okres, w którym liczy się ten booster. */
  limit: {
    entitled: number;
    bought: number;
    available: number;
    nextStart: string | null;
    period: Period | null;
    packsInPeriod: number;
  };
};

export type EditorCard = { id: string; name: string; image: string | null; setIds: string[] };

type Props = {
  seasons: EditorSeason[];
  cards: EditorCard[];
  initial?: {
    id: string;
    entryId: string;
    setId: string;
    packCount: number;
    cards: BoosterCardLine[];
    photoIds: string[];
    reasonType: ReasonType | null;
    reasonNote: string | null;
  };
  /**
   * Admin wpisuje booster za gracza (zaległy albo gracza bez konta): data otwarcia i notatka,
   * bez limitu i powodu, od razu do kolekcji.
   */
  admin?: { playerNickname: string; minDate: string; today: string };
  /** Konto gracza: szkic nowego boostera zapisuje się w telefonie pod tym kluczem (12.21). */
  profileId?: string;
};

type Draft = {
  savedAt: number;
  entryId: string;
  setId: string;
  packCount: number;
  lines: BoosterCardLine[];
  reasonType: ReasonType | null;
  reasonNote: string;
  photos: Blob[];
};

type NewPhoto = { blob: Blob; url: string };

/**
 * Dodawanie i poprawianie boostera. Na telefonie jedna strona: ustawienia, zdjęcia,
 * wyszukiwarka (Enter dodaje kartę), lista dodanych kart i pasek wysyłania przyklejony u dołu.
 * Na komputerze lista kart i wysyłanie są w prawej kolumnie.
 */
export function BoosterEditor({ seasons, cards, initial, admin, profileId }: Props) {
  const t = useTranslations("Boosters");
  const ids = useId();
  const [state, dispatch, pending] = useActionState<BoosterActionState, FormData>(
    async (previous, data) => {
      try {
        return await (admin ? addBoosterByAdminAction : saveBoosterAction)(previous, data);
      } catch (error) {
        // Brak zasięgu: żądanie nie doszło do serwera. Formularz i szkic zostają.
        if (error instanceof TypeError) return { status: "failed", code: "offline" };
        throw error;
      }
    },
    null,
  );
  // Szkic tylko dla nowego boostera gracza
  const draftKey = !initial && !admin && profileId ? boosterDraftKey(profileId) : null;
  const [draftLoaded, setDraftLoaded] = useState(draftKey === null);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  // Telefon bez zasięgu: nie wysyłamy wcale, szkic zostaje (żądanie bez sieci może wisieć długo)
  const [offline, setOffline] = useState(false);
  const [openedOn, setOpenedOn] = useState(admin?.today ?? "");
  const [adminNote, setAdminNote] = useState("");

  const [entryId, setEntryId] = useState(initial?.entryId ?? seasons[0]?.entryId ?? "");
  const season = seasons.find((s) => s.entryId === entryId) ?? seasons[0];
  const [setId, setSetId] = useState(initial?.setId ?? season?.sets[0]?.id ?? "");
  const [packCount, setPackCount] = useState(initial?.packCount ?? 1);
  const [lines, setLines] = useState<BoosterCardLine[]>(initial?.cards ?? []);
  const [photos, setPhotos] = useState<NewPhoto[]>([]);
  const [photoError, setPhotoError] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [showGrid, setShowGrid] = useState(false);
  const [reasonType, setReasonType] = useState<ReasonType | null>(initial?.reasonType ?? null);
  const [reasonNote, setReasonNote] = useState(initial?.reasonNote ?? "");
  const searchRef = useRef<HTMLInputElement>(null);

  // Podglądy zdjęć to adresy blob:, zwalniamy je przy odmontowaniu
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  // Przywrócenie szkicu z telefonu (raz, po otwarciu formularza)
  useEffect(() => {
    if (!draftKey) return;
    let cancelled = false;
    void loadDraft<Draft>(draftKey).then((draft) => {
      if (cancelled) return;
      if (draft && seasons.some((s) => s.entryId === draft.entryId)) {
        setEntryId(draft.entryId);
        setSetId(draft.setId);
        setPackCount(draft.packCount);
        setLines(draft.lines);
        setReasonType(draft.reasonType);
        setReasonNote(draft.reasonNote);
        setPhotos(draft.photos.map((blob) => ({ blob, url: URL.createObjectURL(blob) })));
        setRestoredAt(draft.savedAt);
      }
      setDraftLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [draftKey, seasons]);

  // Zapis szkicu przy każdej zmianie (z krótkim opóźnieniem)
  useEffect(() => {
    if (!draftKey || !draftLoaded) return;
    const empty = lines.length === 0 && photos.length === 0 && reasonNote === "";
    const timer = setTimeout(() => {
      if (empty) {
        void deleteDraft(draftKey);
        return;
      }
      void saveDraft<Draft>(draftKey, {
        savedAt: Date.now(),
        entryId,
        setId,
        packCount,
        lines,
        reasonType,
        reasonNote,
        photos: photos.map((p) => p.blob),
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [draftKey, draftLoaded, entryId, setId, packCount, lines, photos, reasonType, reasonNote]);

  function startOver() {
    if (draftKey) void deleteDraft(draftKey);
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
    setLines([]);
    setReasonType(null);
    setReasonNote("");
    setPackCount(1);
    setRestoredAt(null);
  }

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const setCards = useMemo(() => cards.filter((c) => c.setIds.includes(setId)), [cards, setId]);
  const wanted = normalizeName(query);
  const results = useMemo(() => {
    if (wanted.length < 2) return [];
    const matching = setCards.filter((c) => normalizeName(c.name).includes(wanted));
    return matching
      .sort(
        (a, b) =>
          Number(!normalizeName(a.name).startsWith(wanted)) -
            Number(!normalizeName(b.name).startsWith(wanted)) || a.name.localeCompare(b.name),
      )
      .slice(0, 8);
  }, [setCards, wanted]);

  const total = lines.reduce((s, l) => s + l.count, 0);
  const expected = season ? season.boosterSize.max * packCount : 0;
  const countState = season ? checkCount(total, packCount, season.boosterSize) : "ok";
  const photoCount = (initial?.photoIds.length ?? 0) + photos.length;
  const offSet = lines.filter((l) => !byId.get(l.cardId)?.setIds.includes(setId));
  // Ponad limit: powód i zgoda admina (serwer sprawdza to jeszcze raz przy wysyłce)
  const check = admin
    ? { needsAdmin: false, suggestedReason: null }
    : season
      ? adminCheck({
          period: season.limit.period,
          packsInPeriod: season.limit.packsInPeriod,
          packCount,
        })
      : { needsAdmin: false, suggestedReason: null };
  const chosenReason = reasonType ?? check.suggestedReason;
  const reasonOk = !check.needsAdmin || (chosenReason !== null && reasonNote.trim().length >= 3);
  const canSend =
    !pending &&
    !compressing &&
    lines.length > 0 &&
    photoCount > 0 &&
    countState !== "too-many" &&
    offSet.length === 0 &&
    reasonOk &&
    (!admin ||
      (openedOn >= admin.minDate && openedOn <= admin.today && adminNote.trim().length >= 3));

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
    } else if (event.key === "Escape") {
      setQuery("");
    }
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length === 0) return;
    setPhotoError(false);
    setCompressing(true);
    const added: NewPhoto[] = [];
    for (const file of files.slice(0, Math.max(0, MAX_PHOTOS - photoCount))) {
      try {
        const blob = await compressPhoto(file);
        added.push({ blob, url: URL.createObjectURL(blob) });
      } catch {
        setPhotoError(true);
      }
    }
    setPhotos((current) => [...current, ...added]);
    setCompressing(false);
  }

  function removePhoto(index: number) {
    setPhotos((current) => {
      URL.revokeObjectURL(current[index].url);
      return current.filter((_, i) => i !== index);
    });
  }

  function chooseSeason(next: string) {
    setEntryId(next);
    const nextSeason = seasons.find((s) => s.entryId === next);
    if (nextSeason && !nextSeason.sets.some((s) => s.id === setId)) {
      setSetId(nextSeason.sets[0]?.id ?? "");
    }
  }

  function send() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setOffline(true);
      return;
    }
    setOffline(false);
    const data = new FormData();
    if (initial) data.set("id", initial.id);
    data.set("entryId", entryId);
    data.set("setId", setId);
    data.set("packCount", String(packCount));
    data.set("cards", JSON.stringify(lines));
    if (admin) {
      data.set("openedOn", openedOn);
      data.set("adminNote", adminNote);
    }
    if (check.needsAdmin && chosenReason) {
      data.set("reasonType", chosenReason);
      data.set("reasonNote", reasonNote);
    }
    photos.forEach((p, i) => {
      const ext = p.blob.type === "image/webp" ? "webp" : "jpg";
      data.append("photos", p.blob, `photo-${i + 1}.${ext}`);
    });
    startTransition(() => dispatch(data));
  }

  if (!season) return <p>{t("noSeason")}</p>;

  return (
    <div className={styles.editor}>
      {initial && <p className={styles.note}>{t("editNote")}</p>}
      {restoredAt !== null && (
        <div className={styles.note} role="status">
          <p>{t("draftRestored", { time: new Date(restoredAt) })}</p>
          <button type="button" className={styles.gridToggle} onClick={startOver}>
            {t("draftStartOver")}
          </button>
        </div>
      )}
      {admin && <p className={styles.note}>{t("adminAddNote", { nick: admin.playerNickname })}</p>}

      <section className={styles.settings} aria-labelledby={`${ids}-settings`}>
        <h2 id={`${ids}-settings`} className={styles.heading}>
          {t("stepSettings")}
        </h2>
        <div className={styles.fields}>
          {seasons.length > 1 && !initial && (
            <label className={styles.field}>
              <span>{t("season")}</span>
              <select
                className={styles.input}
                value={entryId}
                onChange={(e) => chooseSeason(e.target.value)}
              >
                {seasons.map((s) => (
                  <option key={s.entryId} value={s.entryId}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={styles.field}>
            <span>{t("set")}</span>
            <select
              className={styles.input}
              value={setId}
              onChange={(e) => setSetId(e.target.value)}
            >
              {season.sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}: {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.field}>
            <span id={`${ids}-packs`}>{t("packCount")}</span>
            <div className={styles.stepper} role="group" aria-labelledby={`${ids}-packs`}>
              <button
                type="button"
                className={styles.stepButton}
                onClick={() => setPackCount((n) => Math.max(1, n - 1))}
                disabled={packCount <= 1}
                aria-label={t("fewerPacks")}
              >
                −
              </button>
              <output className={styles.stepValue} aria-live="polite">
                {packCount}
              </output>
              <button
                type="button"
                className={styles.stepButton}
                onClick={() => setPackCount((n) => Math.min(MAX_PACKS, n + 1))}
                disabled={packCount >= MAX_PACKS}
                aria-label={t("morePacks")}
              >
                +
              </button>
            </div>
          </div>
        </div>
        {season.sets.length === 0 && <p className={styles.warning}>{t("noSets")}</p>}
        <p className={styles.counter}>
          <strong>
            {t("counter", {
              bought: season.limit.bought,
              entitled: season.limit.entitled,
              available: season.limit.available,
            })}
          </strong>
          {season.limit.nextStart && (
            <span className={styles.muted}>
              {" "}
              {t("nextPeriod", { date: season.limit.nextStart })}
            </span>
          )}
        </p>
        {admin && (
          <div className={styles.fields}>
            <label className={styles.field}>
              <span>{t("openedOn")}</span>
              <input
                type="date"
                className={styles.input}
                value={openedOn}
                min={admin.minDate}
                max={admin.today}
                onChange={(e) => setOpenedOn(e.target.value)}
              />
              <span className={styles.muted}>
                {t("openedOnRange", { min: admin.minDate, max: admin.today })}
              </span>
            </label>
            <label className={styles.field}>
              <span>{t("adminNote")}</span>
              <textarea
                className={styles.input}
                rows={2}
                maxLength={500}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={t("adminNotePlaceholder")}
              />
            </label>
          </div>
        )}
        {check.needsAdmin && (
          <fieldset className={styles.reason}>
            <legend className={styles.reasonLegend}>
              {check.suggestedReason === "backlog" ? t("needsAdminBacklog") : t("needsAdminExtra")}
            </legend>
            <div className={styles.reasonTypes}>
              {REASON_TYPES.map((type) => (
                <label key={type} className={styles.reasonType}>
                  <input
                    type="radio"
                    name={`${ids}-reason`}
                    checked={chosenReason === type}
                    onChange={() => setReasonType(type)}
                  />
                  {t(`reasons.${type}`)}
                </label>
              ))}
            </div>
            <label className={styles.field}>
              <span>{t("reasonNote")}</span>
              <textarea
                className={styles.input}
                rows={2}
                maxLength={500}
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder={t("reasonPlaceholder")}
              />
            </label>
          </fieldset>
        )}
      </section>

      <section className={styles.photos} aria-labelledby={`${ids}-photos`}>
        <h2 id={`${ids}-photos`} className={styles.heading}>
          {t("stepPhotos")}{" "}
          <span className={styles.muted}>
            ({photoCount}/{MAX_PHOTOS})
          </span>
        </h2>
        <p className={styles.muted}>{t("photosHint")}</p>
        <div className={styles.photoButtons}>
          <label className={styles.fileButton}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={addPhotos}
              disabled={photoCount >= MAX_PHOTOS || compressing}
              className={styles.fileInput}
            />
            {t("takePhoto")}
          </label>
          <label className={styles.fileButton}>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={addPhotos}
              disabled={photoCount >= MAX_PHOTOS || compressing}
              className={styles.fileInput}
            />
            {t("pickPhotos")}
          </label>
        </div>
        {compressing && <p role="status">{t("compressing")}</p>}
        {photoError && <p className={styles.warning}>{t("photoError")}</p>}
        {photoCount > 0 && (
          <ul className={styles.thumbs}>
            {initial?.photoIds.map((photoId, i) => (
              <li key={photoId} className={styles.thumb}>
                {/* eslint-disable-next-line @next/next/no-img-element -- zdjęcie z naszej trasy, z kontrolą dostępu */}
                <img
                  src={`/cards/boosters/photo/${photoId}`}
                  alt={t("savedPhotoAlt", { n: i + 1 })}
                />
              </li>
            ))}
            {photos.map((p, i) => (
              <li key={p.url} className={styles.thumb}>
                {/* eslint-disable-next-line @next/next/no-img-element -- podgląd pliku z telefonu (blob:) */}
                <img src={p.url} alt={t("newPhotoAlt", { n: i + 1 })} />
                <button
                  type="button"
                  className={styles.removePhoto}
                  onClick={() => removePhoto(i)}
                  aria-label={t("removePhoto", { n: i + 1 })}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {initial && initial.photoIds.length > 0 && (
          <p className={styles.muted}>{t("savedPhotosStay")}</p>
        )}
      </section>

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
            aria-controls={`${ids}-results`}
          />
        </label>
        <ul id={`${ids}-results`} className={styles.results} aria-label={t("results")}>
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
        {wanted.length >= 2 && results.length === 0 && (
          <p className={styles.muted}>{t("noResults")}</p>
        )}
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
            {(wanted.length >= 2
              ? setCards.filter((c) => normalizeName(c.name).includes(wanted))
              : setCards
            ).map((card) => {
              const count = lines.find((l) => l.cardId === card.id)?.count ?? 0;
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    className={styles.gridCard}
                    onClick={() => change(card.id, 1)}
                    aria-label={t("addCard", { name: card.name, count })}
                  >
                    <CardImage
                      src={card.image}
                      name={card.name}
                      sizes="(min-width: 64rem) 10rem, 30vw"
                    />
                    {count > 0 && (
                      <span className={styles.badge} aria-hidden="true">
                        {count}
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
        {lines.length === 0 ? (
          <p className={styles.muted}>{t("listEmpty")}</p>
        ) : (
          <ul className={styles.lines}>
            {lines.map((line) => {
              const card = byId.get(line.cardId);
              const wrongSet = !card?.setIds.includes(setId);
              return (
                <li key={line.cardId} className={styles.line}>
                  <span className={styles.lineName}>
                    {card?.name ?? "?"}
                    {wrongSet && <span className={styles.warning}> · {t("notInSet")}</span>}
                  </span>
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
        )}

        <div className={styles.bar}>
          <p className={styles.total} aria-live="polite">
            <strong>{t("total", { total, expected })}</strong>
            {countState === "too-few" && lines.length > 0 && (
              <span className={styles.warning}>{t("tooFew")}</span>
            )}
            {countState === "too-many" && <span className={styles.error}>{t("tooMany")}</span>}
            {photoCount === 0 && <span className={styles.muted}>{t("needPhoto")}</span>}
            {check.needsAdmin && !reasonOk && (
              <span className={styles.muted}>{t("needReason")}</span>
            )}
          </p>
          {offline ? (
            <p role="alert" className={styles.error}>
              {t("errors.offline")}
            </p>
          ) : (
            state?.status === "failed" && (
              <p role="alert" className={styles.error}>
                {t(`errors.${state.code}`)}
              </p>
            )
          )}
          <Button type="button" onClick={send} disabled={!canSend}>
            {pending
              ? t("sending")
              : admin
                ? t("addToCollection")
                : initial
                  ? t("resend")
                  : t("send")}
          </Button>
        </div>
      </aside>
    </div>
  );
}
