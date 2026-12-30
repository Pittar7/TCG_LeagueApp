"use client";

import type { BoosterMode } from "@/server/boosters/periods";
import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";
import { saveSeasonAction, type SeasonActionState } from "@/app/admin/seasons/actions";
import { Button } from "@/components/Button/Button";
import { Markdown } from "@/components/Markdown/Markdown";
import {
  SEASON_FORMATS,
  SEASON_STATUSES,
  STARTER_POLICIES,
  SUPPORTED_FORMATS,
  availableStarters,
  defaultStarterSelection,
  policyAllows,
  reasonRequired,
  type SeasonFormat,
  type SeasonStatus,
  type StarterPolicy,
} from "@/server/seasons/rules";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./SeasonForm.module.css";

export type SeasonFormValues = {
  id?: string;
  leagueId: string;
  name: string;
  status: SeasonStatus;
  /** Status zapisany w bazie (null przy nowym sezonie): od niego zależy, czy potrzebny jest powód. */
  savedStatus: SeasonStatus | null;
  format: SeasonFormat;
  startsOn: string;
  endsOn: string;
  starterPolicy: StarterPolicy;
  requireOfficialDeckRules: boolean;
  boosterMode: BoosterMode;
  boosterQty: number;
  boosterEveryWeeks: number;
  rulesMd: string;
  setIds: string[];
  starterIds: string[] | null;
};

type Props = {
  leagueName: string;
  sets: { id: string; code: string; name: string }[];
  starters: { id: string; name: string; kind: "official" | "custom"; archived: boolean }[];
  initial: SeasonFormValues;
  saved: boolean;
};

/**
 * Ustawienia sezonu. Każdą zasadę można zmienić w dowolnym momencie.
 * Poza szkicem zmiana wymaga powodu, który trafia do logu zmian.
 */
export function SeasonForm({ leagueName, sets, starters, initial, saved }: Props) {
  const t = useTranslations("Seasons");
  const ids = useId();
  const [state, action, pending] = useActionState<SeasonActionState, FormData>(
    saveSeasonAction,
    null,
  );
  const [policy, setPolicy] = useState<StarterPolicy>(initial.starterPolicy);
  const [chosenStarters, setChosenStarters] = useState<Set<string>>(
    () => new Set(initial.starterIds ?? defaultStarterSelection(starters, initial.starterPolicy)),
  );
  const [chosenSets, setChosenSets] = useState<Set<string>>(() => new Set(initial.setIds));
  const [rules, setRules] = useState(initial.rulesMd);
  const [preview, setPreview] = useState(false);
  const needsReason = reasonRequired(initial.savedStatus);
  const available = availableStarters(starters, chosenStarters, policy);

  // Gdy zasada dopuszcza nowy rodzaj talii, jego talie od razu zaznaczamy.
  // Admin może je potem odznaczyć pojedynczo.
  function changePolicy(next: StarterPolicy) {
    const newlyAllowed = starters.filter(
      (s) => !s.archived && policyAllows(next, s.kind) && !policyAllows(policy, s.kind),
    );
    setChosenStarters((current) => new Set([...current, ...newlyAllowed.map((s) => s.id)]));
    setPolicy(next);
  }

  const toggle = (set: Set<string>, value: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    return next;
  };

  return (
    <form onSubmit={keepFormValues(action)} className={styles.form}>
      <input type="hidden" name="id" value={initial.id ?? ""} />
      <input type="hidden" name="leagueId" value={initial.leagueId} />
      {saved && !state && (
        <p role="status" className={styles.success}>
          {t("saved")}
        </p>
      )}
      <p className={styles.muted}>{t("league", { name: leagueName })}</p>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("basics")}</legend>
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
          <span>{t("status")}</span>
          <select name="status" defaultValue={initial.status} className={styles.input}>
            {SEASON_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`statuses.${s}`)}
              </option>
            ))}
          </select>
          <span className={styles.hint}>{t("statusHint")}</span>
        </label>
        <div className={styles.dates}>
          <label className={styles.field}>
            <span>{t("startsOn")}</span>
            <input
              type="date"
              name="startsOn"
              defaultValue={initial.startsOn}
              className={styles.input}
            />
          </label>
          <label className={styles.field}>
            <span>{t("endsOn")}</span>
            <input
              type="date"
              name="endsOn"
              defaultValue={initial.endsOn}
              className={styles.input}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("format")}</legend>
        {SEASON_FORMATS.map((f) => {
          const supported = SUPPORTED_FORMATS.includes(f);
          return (
            <label key={f} className={styles.choice}>
              <input
                type="radio"
                name="format"
                value={f}
                defaultChecked={initial.format === f}
                disabled={!supported}
              />
              <span>
                <strong>{t(`formats.${f}`)}</strong>
                <span className={styles.hint}>
                  {supported ? t(`formatTexts.${f}`) : t("comingSoon")}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("sets")}</legend>
        <p className={styles.hint}>{t("setsHint")}</p>
        <div className={styles.grid}>
          {sets.map((s) => (
            <label key={s.id} className={styles.choice}>
              <input
                type="checkbox"
                name="setIds"
                value={s.id}
                checked={chosenSets.has(s.id)}
                onChange={(e) => setChosenSets((c) => toggle(c, s.id, e.target.checked))}
              />
              <span>
                {s.name} ({s.code})
              </span>
            </label>
          ))}
        </div>
        {chosenSets.size === 0 && <p className={styles.warning}>{t("noSets")}</p>}
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("starters")}</legend>
        <p className={styles.hint}>{t("policyHint")}</p>
        <div className={styles.choices}>
          {STARTER_POLICIES.map((p) => (
            <label key={p} className={styles.choice}>
              <input
                type="radio"
                name="starterPolicy"
                value={p}
                checked={policy === p}
                onChange={() => changePolicy(p)}
              />
              <span>{t(`policies.${p}`)}</span>
            </label>
          ))}
        </div>
        {starters.length === 0 ? (
          <p className={styles.warning}>{t("noStartersDefined")}</p>
        ) : (
          <div className={styles.grid}>
            {starters.map((s) => {
              const excluded = !policyAllows(policy, s.kind);
              return (
                <label key={s.id} className={styles.choice}>
                  <input
                    type="checkbox"
                    name="starterIds"
                    value={s.id}
                    checked={chosenStarters.has(s.id)}
                    onChange={(e) => setChosenStarters((c) => toggle(c, s.id, e.target.checked))}
                  />
                  <span>
                    <span className={excluded || s.archived ? styles.excluded : undefined}>
                      {s.name}
                    </span>
                    <span className={styles.hint}>
                      {[
                        t(`kinds.${s.kind}`),
                        s.archived ? t("archivedStarter") : null,
                        excluded ? t("excludedByPolicy") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
        <p className={available.length === 0 ? styles.warning : styles.hint} aria-live="polite">
          {t("availableCount", { count: available.length })}
        </p>
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("boosterRules")}</legend>
        <p className={styles.hint}>{t("boosterRulesHint")}</p>
        {(["per_tournament", "every_weeks"] as const).map((mode) => (
          <label key={mode} className={styles.choice}>
            <input
              type="radio"
              name="boosterMode"
              value={mode}
              defaultChecked={initial.boosterMode === mode}
            />
            <span>{t(`boosterModes.${mode}`)}</span>
          </label>
        ))}
        <div className={styles.dates}>
          <label className={styles.field}>
            <span>{t("boosterQty")}</span>
            <input
              type="number"
              name="boosterQty"
              min={1}
              max={10}
              required
              defaultValue={initial.boosterQty}
              className={styles.input}
            />
          </label>
          <label className={styles.field}>
            <span>{t("boosterEveryWeeks")}</span>
            <input
              type="number"
              name="boosterEveryWeeks"
              min={1}
              max={12}
              required
              defaultValue={initial.boosterEveryWeeks}
              className={styles.input}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("deckRules")}</legend>
        <label className={styles.choice}>
          <input
            type="checkbox"
            name="requireOfficialDeckRules"
            defaultChecked={initial.requireOfficialDeckRules}
          />
          <span>
            {t("requireOfficial")}
            <span className={styles.hint}>{t("requireOfficialHint")}</span>
          </span>
        </label>
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("rules")}</legend>
        <div className={styles.tabs}>
          <Button
            size="sm"
            variant={preview ? "secondary" : "primary"}
            onClick={() => setPreview(false)}
            aria-pressed={!preview}
          >
            {t("edit")}
          </Button>
          <Button
            size="sm"
            variant={preview ? "primary" : "secondary"}
            onClick={() => setPreview(true)}
            aria-pressed={preview}
          >
            {t("preview")}
          </Button>
        </div>
        {/* Pole zostaje w formularzu także w podglądzie, żeby treść się zapisała */}
        <textarea
          id={`${ids}-rules`}
          name="rulesMd"
          value={rules}
          onChange={(e) => setRules(e.target.value)}
          rows={12}
          maxLength={20000}
          className={`${styles.textarea} ${preview ? styles.hidden : ""}`}
          aria-label={t("rules")}
          placeholder={t("rulesPlaceholder")}
        />
        {preview && (
          <div className={styles.preview}>
            {rules.trim() ? (
              <Markdown>{rules}</Markdown>
            ) : (
              <p className={styles.muted}>{t("rulesEmpty")}</p>
            )}
          </div>
        )}
        <p className={styles.hint}>{t("markdownHint")}</p>
      </fieldset>

      {/* Pasek zapisu przyklejony do dołu ekranu */}
      <div className={styles.saveBar}>
        {needsReason && (
          <label className={styles.reason}>
            <span>{t("reason")}</span>
            <input
              name="reason"
              required
              minLength={3}
              maxLength={500}
              className={styles.input}
              placeholder={t("reasonPlaceholder")}
            />
          </label>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
        {state?.status === "failed" && (
          <p role="alert" className={styles.error}>
            {t(`errors.${state.code}`)}
          </p>
        )}
      </div>
    </form>
  );
}
