"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import {
  chooseStarterAction,
  withdrawEntryAction,
  type EntryActionState,
} from "@/app/leagues/actions";
import { Button } from "@/components/Button/Button";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./Entry.module.css";

export function WithdrawButton({ entryId }: { entryId: string }) {
  const t = useTranslations("Entry");
  const [state, action, pending] = useActionState<EntryActionState, FormData>(
    withdrawEntryAction,
    null,
  );
  return (
    <form onSubmit={keepFormValues(action)}>
      <input type="hidden" name="entryId" value={entryId} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {t("withdraw")}
      </Button>
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {t(`errors.${state.code}`)}
        </p>
      )}
    </form>
  );
}

export function ChooseStarterForm({
  entryId,
  starters,
}: {
  entryId: string;
  starters: { id: string; name: string }[];
}) {
  const t = useTranslations("Entry");
  const [state, action, pending] = useActionState<EntryActionState, FormData>(
    chooseStarterAction,
    null,
  );
  if (starters.length === 0) return <p className={styles.muted}>{t("noStarters")}</p>;
  return (
    <form onSubmit={keepFormValues(action)} className={styles.form}>
      <input type="hidden" name="entryId" value={entryId} />
      <label className={styles.field}>
        <span>{t("chooseStarter")}</span>
        <select name="starterId" required className={styles.input} defaultValue="">
          <option value="" disabled>
            {t("chooseStarterPlaceholder")}
          </option>
          {starters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div>
        <Button type="submit" size="sm" disabled={pending}>
          {t("sendStarter")}
        </Button>
      </div>
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {t(`errors.${state.code}`)}
        </p>
      )}
    </form>
  );
}
