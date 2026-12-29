"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import {
  approveEntryAction,
  approveStarterAction,
  markSeenAction,
  rejectEntryAction,
  returnStarterAction,
  type DecisionState,
} from "@/app/admin/entries/actions";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./EntryDecision.module.css";

function Result({ state }: { state: DecisionState }) {
  const t = useTranslations("EntriesAdmin");
  if (!state) return null;
  return state.status === "done" ? (
    <p role="status" className={styles.ok}>
      {t(`done.${state.what}`)}
    </p>
  ) : (
    <p role="alert" className={styles.error}>
      {t(`errors.${state.code}`)}
    </p>
  );
}

/** Formularz z komentarzem (odrzucenie, odesłanie talii): pokazuje się po kliknięciu. */
function NoteAction({
  entryId,
  label,
  confirm,
  run,
}: {
  entryId: string;
  label: string;
  confirm: string;
  run: (state: DecisionState, formData: FormData) => Promise<DecisionState>;
}) {
  const t = useTranslations("EntriesAdmin");
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<DecisionState, FormData>(run, null);
  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }
  return (
    <form onSubmit={keepFormValues(action)} className={styles.note}>
      <input type="hidden" name="entryId" value={entryId} />
      <label className={styles.field}>
        <span>{t("note")}</span>
        <input name="note" required minLength={3} maxLength={500} className={styles.input} />
      </label>
      <div className={styles.buttons}>
        <Button type="submit" size="sm" variant="danger" disabled={pending}>
          {confirm}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

function SimpleAction({
  entryId,
  label,
  run,
  extra,
  variant = "primary",
}: {
  entryId: string;
  label: string;
  run: (state: DecisionState, formData: FormData) => Promise<DecisionState>;
  extra?: Record<string, string>;
  variant?: "primary" | "secondary";
}) {
  const [state, action, pending] = useActionState<DecisionState, FormData>(run, null);
  return (
    <form onSubmit={keepFormValues(action)}>
      <input type="hidden" name="entryId" value={entryId} />
      {Object.entries(extra ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {label}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** Przyciski przy zgłoszeniu, które czeka na zatwierdzenie. */
export function PendingEntryActions({
  entryId,
  hasStarter,
  canApprove,
}: {
  entryId: string;
  hasStarter: boolean;
  canApprove: boolean;
}) {
  const t = useTranslations("EntriesAdmin");
  if (!canApprove) return <p className={styles.hint}>{t("organizerOnly")}</p>;
  return (
    <div className={styles.buttons}>
      {hasStarter && (
        <SimpleAction
          entryId={entryId}
          label={t("approveBoth")}
          run={approveEntryAction}
          extra={{ withStarter: "true" }}
        />
      )}
      <SimpleAction
        entryId={entryId}
        label={hasStarter ? t("approvePlayerOnly") : t("approvePlayer")}
        run={approveEntryAction}
        variant={hasStarter ? "secondary" : "primary"}
      />
      {hasStarter && (
        <NoteAction
          entryId={entryId}
          label={t("returnStarter")}
          confirm={t("returnStarterConfirm")}
          run={returnStarterAction}
        />
      )}
      <NoteAction
        entryId={entryId}
        label={t("reject")}
        confirm={t("rejectConfirm")}
        run={rejectEntryAction}
      />
    </div>
  );
}

/** Przyciski przy talii zatwierdzonego kandydata. */
export function StarterActions({ entryId }: { entryId: string }) {
  const t = useTranslations("EntriesAdmin");
  return (
    <div className={styles.buttons}>
      <SimpleAction entryId={entryId} label={t("approveStarter")} run={approveStarterAction} />
      <NoteAction
        entryId={entryId}
        label={t("returnStarter")}
        confirm={t("returnStarterConfirm")}
        run={returnStarterAction}
      />
    </div>
  );
}

/** „Widziane” dla wszystkich nowych widzów z listy. */
export function MarkSeen({ entryIds }: { entryIds: string[] }) {
  const t = useTranslations("EntriesAdmin");
  const [state, action, pending] = useActionState<DecisionState, FormData>(markSeenAction, null);
  return (
    <form onSubmit={keepFormValues(action)}>
      {entryIds.map((id) => (
        <input key={id} type="hidden" name="entryId" value={id} />
      ))}
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        {t("markSeen")}
      </Button>
      <Result state={state} />
    </form>
  );
}
