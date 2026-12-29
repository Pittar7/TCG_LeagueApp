"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { saveSkippedSetsAction, type SkipSetsState } from "@/app/admin/cards/import/actions";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./SkipSetsForm.module.css";

type SetOption = { code: string; name: string; skipped: boolean };

/**
 * Dodatki do importu: odznaczony dodatek trafia do trwałego ustawienia „pomijane dodatki”
 * (reguła skip_set), więc kolejne importy też go pomijają. Zmiana wymaga powodu.
 */
export function SkipSetsForm({ sets }: { sets: SetOption[] }) {
  const t = useTranslations("CardImport.skip");
  const [state, action, pending] = useActionState<SkipSetsState, FormData>(
    saveSkippedSetsAction,
    null,
  );
  const [checked, setChecked] = useState(() =>
    Object.fromEntries(sets.map((s) => [s.code, !s.skipped])),
  );
  const changed = sets.some((s) => checked[s.code] === s.skipped);

  if (sets.length === 0) return null;

  return (
    <details className={styles.box}>
      <summary>
        {t("title")}
        {sets.some((s) => s.skipped) &&
          ` · ${t("skippedCount", { count: sets.filter((s) => s.skipped).length })}`}
      </summary>
      <form onSubmit={keepFormValues(action)} className={styles.form}>
        <p className={styles.text}>{t("text")}</p>
        <div className={styles.sets}>
          {sets.map((s) => (
            <label key={s.code} className={styles.set}>
              <input type="hidden" name="known" value={s.code} />
              <input
                type="checkbox"
                name="import"
                value={s.code}
                checked={checked[s.code]}
                onChange={(e) => setChecked((c) => ({ ...c, [s.code]: e.target.checked }))}
              />
              <span>
                {s.name} ({s.code})
              </span>
            </label>
          ))}
        </div>
        {changed && (
          <label className={styles.field}>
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
        <div>
          <Button type="submit" variant="secondary" size="sm" disabled={!changed || pending}>
            {t("save")}
          </Button>
        </div>
        {state?.status === "saved" && <p role="status">{t("saved")}</p>}
        {state?.status === "failed" && (
          <p role="alert" className={styles.error}>
            {state.code === "reason-required" ? t("reasonRequired") : t("failed")}
          </p>
        )}
      </form>
    </details>
  );
}
