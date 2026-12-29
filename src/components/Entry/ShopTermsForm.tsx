"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { saveShopTermsAction, type ShopActionState } from "@/app/admin/shop/actions";
import { Button } from "@/components/Button/Button";
import { Markdown } from "@/components/Markdown/Markdown";
import { keepFormValues } from "@/lib/keep-form-values";
import styles from "./Entry.module.css";

/** Regulamin sklepu w Markdownie z podglądem. Zmiana treści to nowa wersja do akceptacji. */
export function ShopTermsForm({ shopId, initial }: { shopId: string; initial: string }) {
  const t = useTranslations("ShopAdmin");
  const [state, action, pending] = useActionState<ShopActionState, FormData>(
    saveShopTermsAction,
    null,
  );
  const [text, setText] = useState(initial);
  const [preview, setPreview] = useState(false);
  return (
    <form onSubmit={keepFormValues(action)} className={styles.form}>
      <input type="hidden" name="shopId" value={shopId} />
      <div className={styles.submit}>
        <Button size="sm" variant="secondary" onClick={() => setPreview((p) => !p)}>
          {preview ? t("edit") : t("preview")}
        </Button>
      </div>
      {preview ? (
        <div className={styles.terms}>
          {text.trim() ? <Markdown>{text}</Markdown> : <p className={styles.muted}>{t("empty")}</p>}
        </div>
      ) : null}
      <textarea
        name="termsMd"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={14}
        maxLength={20000}
        className={styles.textarea}
        hidden={preview}
        aria-label={t("terms")}
      />
      <p className={styles.hint}>{t("versionHint")}</p>
      <div className={styles.submit}>
        <Button type="submit" disabled={pending || text === initial}>
          {t("save")}
        </Button>
        {state?.status === "saved" && <p role="status">{t("saved")}</p>}
        {state?.status === "failed" && (
          <p role="alert" className={styles.error}>
            {t(`errors.${state.code}`)}
          </p>
        )}
      </div>
    </form>
  );
}
