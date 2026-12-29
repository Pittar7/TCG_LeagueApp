"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState, type FormEvent } from "react";
import {
  deleteCardAction,
  saveCorrectionsAction,
  setHiddenAction,
  type CardAdminState,
} from "@/app/cards/database/actions";
import { Button } from "@/components/Button/Button";
import type { EditableFieldKind } from "@/games/types";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./CardAdminPanel.module.css";

export type AdminField = {
  key: string;
  kind: EditableFieldKind;
  label: string;
  options?: { value: string; label: string }[];
  /** Wartość ze źródła jako tekst do wyświetlenia. */
  sourceText: string;
  /** Aktualna wartość w polu formularza (z poprawką, jeśli jest). */
  input: string | string[];
  corrected: boolean;
};

type Props = {
  cardName: string;
  hidden: boolean;
  fields: AdminField[];
};

type Mode = "keep" | "set" | "revert";

/**
 * Narzędzia admina w okienku i na stronie karty: poprawki pól, ukrywanie i usuwanie.
 * Każda zmiana wymaga powodu (oprócz usunięcia, które ma osobne potwierdzenie).
 */
export function CardAdminPanel({ cardName, hidden, fields }: Props) {
  const t = useTranslations("CardAdmin");
  const [open, setOpen] = useState<"none" | "edit" | "hide" | "delete">("none");
  // Po udanym zapisie formularz się zamyka (w akcji, nie w efekcie).
  const closeOn =
    (action: typeof saveCorrectionsAction, ok: string[]) =>
    async (state: CardAdminState, formData: FormData) => {
      const result = await action(state, formData);
      if (result && ok.includes(result.status)) setOpen("none");
      return result;
    };
  const [saveState, save, saving] = useActionState<CardAdminState, FormData>(
    closeOn(saveCorrectionsAction, ["saved"]),
    null,
  );
  const [hideState, hide, hiding] = useActionState<CardAdminState, FormData>(
    closeOn(setHiddenAction, ["hidden", "unhidden"]),
    null,
  );
  const [deleteState, remove, removing] = useActionState<CardAdminState, FormData>(
    deleteCardAction,
    null,
  );

  const lastState =
    open === "edit"
      ? saveState
      : open === "hide"
        ? hideState
        : open === "delete"
          ? deleteState
          : (saveState ?? hideState);

  return (
    <section className={styles.panel} aria-labelledby="card-admin">
      <h3 id="card-admin" className={styles.title}>
        {t("title")}
      </h3>
      <div className={styles.buttons}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setOpen(open === "edit" ? "none" : "edit")}
          aria-expanded={open === "edit"}
        >
          {t("edit")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setOpen(open === "hide" ? "none" : "hide")}
          aria-expanded={open === "hide"}
        >
          {hidden ? t("unhide") : t("hide")}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          onClick={() => setOpen(open === "delete" ? "none" : "delete")}
          aria-expanded={open === "delete"}
        >
          {t("delete")}
        </Button>
      </div>

      {open === "edit" && (
        <CorrectionForm cardName={cardName} fields={fields} action={save} pending={saving} />
      )}

      {open === "hide" && (
        <form onSubmit={keepFormValues(hide)} className={styles.form}>
          <input type="hidden" name="cardName" value={cardName} />
          <input type="hidden" name="hidden" value={hidden ? "false" : "true"} />
          <p>{hidden ? t("unhideText") : t("hideText")}</p>
          <ReasonField />
          <div className={styles.buttons}>
            <Button type="submit" size="sm" disabled={hiding}>
              {hidden ? t("unhideConfirm") : t("hideConfirm")}
            </Button>
          </div>
        </form>
      )}

      {open === "delete" && (
        <form onSubmit={keepFormValues(remove)} className={`${styles.form} ${styles.danger}`}>
          <input type="hidden" name="cardName" value={cardName} />
          <p className={styles.strong}>{t("deleteTitle", { name: cardName })}</p>
          <p>{t("deleteText")}</p>
          <div className={styles.buttons}>
            <Button type="submit" variant="danger" size="sm" disabled={removing}>
              {t("deleteConfirm")}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen("none")}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      )}

      <StateMessage state={lastState} />
    </section>
  );
}

function ReasonField() {
  const t = useTranslations("CardAdmin");
  return (
    <label className={styles.field}>
      <span className={styles.label}>{t("reason")}</span>
      <input
        name="reason"
        required
        minLength={3}
        maxLength={500}
        className={styles.input}
        placeholder={t("reasonPlaceholder")}
      />
    </label>
  );
}

function StateMessage({ state }: { state: CardAdminState }) {
  const t = useTranslations("CardAdmin");
  if (!state) return null;
  if (state.status === "failed") {
    return (
      <p role="alert" className={`${styles.message} ${styles.error}`}>
        {t(`errors.${state.code}`, { field: state.field ?? "" })}
      </p>
    );
  }
  return (
    <p role="status" className={`${styles.message} ${styles.success}`}>
      {t(`done.${state.status}`)}
    </p>
  );
}

function sameValue(a: string | string[], b: string | string[]) {
  return (
    JSON.stringify(Array.isArray(a) ? [...a].sort() : a.trim()) ===
    JSON.stringify(Array.isArray(b) ? [...b].sort() : b.trim())
  );
}

function CorrectionForm({
  cardName,
  fields,
  action,
  pending,
}: {
  cardName: string;
  fields: AdminField[];
  action: (formData: FormData) => void;
  pending: boolean;
}) {
  const t = useTranslations("CardAdmin");
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.key, f.input])),
  );
  const [reverts, setReverts] = useState<Record<string, boolean>>({});

  const modeOf = (field: AdminField): Mode => {
    if (reverts[field.key]) return "revert";
    return sameValue(values[field.key], field.input) ? "keep" : "set";
  };
  const changedCount = fields.filter((f) => modeOf(f) !== "keep").length;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (changedCount === 0) event.preventDefault();
    else keepFormValues(action)(event);
  }

  return (
    <form onSubmit={onSubmit} className={styles.form}>
      <input type="hidden" name="cardName" value={cardName} />
      <p>{t("editText")}</p>
      <div className={styles.fields}>
        {fields.map((field) => {
          const mode = modeOf(field);
          const value = values[field.key];
          const set = (next: string | string[]) => setValues((v) => ({ ...v, [field.key]: next }));
          return (
            <fieldset key={field.key} className={styles.fieldBox} data-mode={mode}>
              <legend className={styles.label}>{field.label}</legend>
              <input type="hidden" name={`mode:${field.key}`} value={mode} />
              <p className={styles.source}>{t("fromSource", { value: field.sourceText })}</p>
              <FieldInput field={field} value={value} onChange={set} disabled={mode === "revert"} />
              {field.corrected && (
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={!!reverts[field.key]}
                    onChange={(e) => setReverts((r) => ({ ...r, [field.key]: e.target.checked }))}
                  />
                  {t("revert")}
                </label>
              )}
            </fieldset>
          );
        })}
      </div>
      <ReasonField />
      <div className={styles.buttons}>
        <Button type="submit" size="sm" disabled={pending || changedCount === 0}>
          {pending ? t("saving") : t("save", { count: changedCount })}
        </Button>
      </div>
    </form>
  );
}

function FieldInput({
  field,
  value,
  onChange,
  disabled,
}: {
  field: AdminField;
  value: string | string[];
  onChange: (next: string | string[]) => void;
  disabled: boolean;
}) {
  const t = useTranslations("CardAdmin");
  const name = `value:${field.key}`;

  switch (field.kind) {
    case "longText":
      return (
        <textarea
          name={name}
          value={value as string}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          rows={4}
          className={styles.input}
          aria-label={field.label}
        />
      );
    case "choice":
      return (
        <select
          name={name}
          value={value as string}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={styles.input}
          aria-label={field.label}
        >
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "multiChoice": {
      const selected = value as string[];
      return (
        <div className={styles.choices}>
          {field.options?.map((o) => (
            <label key={o.value} className={styles.check}>
              <input
                type="checkbox"
                name={name}
                value={o.value}
                checked={selected.includes(o.value)}
                disabled={disabled}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...selected, o.value]
                      : selected.filter((v) => v !== o.value),
                  )
                }
              />
              {o.label}
            </label>
          ))}
        </div>
      );
    }
    case "boolean":
      return (
        <select
          name={name}
          value={value as string}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={styles.input}
          aria-label={field.label}
        >
          <option value="true">{t("yes")}</option>
          <option value="false">{t("no")}</option>
        </select>
      );
    default:
      return (
        <input
          name={name}
          value={value as string}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          inputMode={field.kind === "integer" ? "numeric" : undefined}
          placeholder={
            field.kind === "stat"
              ? t("statHint")
              : field.kind === "list"
                ? t("listHint")
                : undefined
          }
          className={styles.input}
          aria-label={field.label}
        />
      );
  }
}
