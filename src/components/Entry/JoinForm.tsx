"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { submitEntryAction, type EntryActionState } from "@/app/leagues/actions";
import { Button } from "@/components/Button/Button";
import { Markdown } from "@/components/Markdown/Markdown";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./Entry.module.css";

type Props = {
  seasonId: string;
  seasonActive: boolean;
  back: string;
  starters: { id: string; name: string; kind: "official" | "custom"; total: number }[];
  officialId: string;
  officialNick: string;
  /** Regulamin sklepu do akceptacji (pusty: brak albo już zaakceptowany). */
  termsMd: string;
};

/** Zgłoszenie do sezonu: gracz albo widz, ID z oficjalnej aplikacji, talia startowa, regulamin. */
export function JoinForm(props: Props) {
  const t = useTranslations("Entry");
  const kinds = useTranslations("Seasons.kinds");
  const [state, action, pending] = useActionState<EntryActionState, FormData>(
    submitEntryAction,
    null,
  );
  const [role, setRole] = useState<"player" | "spectator">("player");

  return (
    <form onSubmit={keepFormValues(action)} className={styles.joinForm}>
      <input type="hidden" name="seasonId" value={props.seasonId} />
      <input type="hidden" name="back" value={props.back} />
      {props.seasonActive && <p className={styles.notice}>{t("activeNotice")}</p>}

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("roleTitle")}</legend>
        {(["player", "spectator"] as const).map((r) => (
          <label key={r} className={styles.choice}>
            <input
              type="radio"
              name="role"
              value={r}
              checked={role === r}
              onChange={() => setRole(r)}
            />
            <span>
              <strong>{t(`roles.${r}`)}</strong>
              <span className={styles.hint}>{t(`roleTexts.${r}`)}</span>
            </span>
          </label>
        ))}
        {role === "spectator" && (
          <label className={styles.choice}>
            <input type="checkbox" name="spectatorConfirmed" required />
            <span>{t("spectatorConfirm")}</span>
          </label>
        )}
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.legend}>{t("officialTitle")}</legend>
        <label className={styles.field}>
          <span>
            {t("officialId")}
            {role === "spectator" && ` ${t("optional")}`}
          </span>
          <input
            name="officialId"
            defaultValue={props.officialId}
            required={role === "player"}
            maxLength={40}
            className={styles.input}
            autoComplete="off"
          />
          <span className={styles.hint}>{t("officialIdHint")}</span>
        </label>
        <label className={styles.field}>
          <span>
            {t("officialNick")} {t("optional")}
          </span>
          <input
            name="officialNick"
            defaultValue={props.officialNick}
            maxLength={40}
            className={styles.input}
            autoComplete="off"
          />
        </label>
      </fieldset>

      {role === "player" && (
        <fieldset className={styles.section}>
          <legend className={styles.legend}>{t("starterTitle")}</legend>
          <p className={styles.hint}>{t("starterHint")}</p>
          {props.starters.map((s) => (
            <label key={s.id} className={styles.choice}>
              <input type="radio" name="starterId" value={s.id} />
              <span>
                <strong>{s.name}</strong>
                <span className={styles.hint}>
                  {kinds(s.kind)} · {t("cards", { count: s.total })}
                </span>
              </span>
            </label>
          ))}
          <label className={styles.choice}>
            <input type="radio" name="starterId" value="" defaultChecked />
            <span>{t("starterLater")}</span>
          </label>
        </fieldset>
      )}

      {props.termsMd && (
        <fieldset className={styles.section}>
          <legend className={styles.legend}>{t("termsTitle")}</legend>
          <div className={styles.terms}>
            <Markdown>{props.termsMd}</Markdown>
          </div>
          <label className={styles.choice}>
            <input type="checkbox" name="acceptTerms" required />
            <span>{t("acceptTerms")}</span>
          </label>
        </fieldset>
      )}

      <div className={styles.submit}>
        <Button type="submit" disabled={pending}>
          {pending ? t("sending") : role === "player" ? t("sendPlayer") : t("sendSpectator")}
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
