"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { claimCodeAction, type ClaimCodeFormState } from "@/app/admin/players/actions";
import { useOrigin } from "@/components/Booster/BoosterQr";
import { Button } from "@/components/Button/Button";
import { QrSvg } from "@/components/Qr/QrSvg";
import styles from "./ClaimCodePanel.module.css";

/**
 * Kod do przejęcia profilu bez konta (12.64), w karcie gracza w Panelu → Gracze.
 * Kod widać tylko raz, zaraz po wygenerowaniu: duże litery, link i kod QR do pokazania graczowi.
 * Telefon: kod, pod nim QR na całą szerokość karty. Komputer (od 40rem): kod i QR obok siebie.
 */
export function ClaimCodePanel({
  profileId,
  status,
}: {
  profileId: string;
  /** Opis stanu ostatniego kodu (np. „Kod ważny do 7 stycznia”), gotowy tekst z serwera. */
  status: string | null;
}) {
  const t = useTranslations("ClaimCode");
  const format = useFormatter();
  const origin = useOrigin();
  const [state, dispatch, pending] = useActionState<ClaimCodeFormState, FormData>(
    claimCodeAction,
    null,
  );
  const [copied, setCopied] = useState(false);
  const done = state?.status === "done" ? state : null;
  const url = done && origin ? `${origin}/register?code=${done.code}` : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={styles.panel}>
      {status && !done && <p className={styles.status}>{status}</p>}
      <form action={dispatch}>
        <input type="hidden" name="profileId" value={profileId} />
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>
          {status ? t("regenerate") : t("generate")}
        </Button>
      </form>
      {state?.status === "failed" && (
        <p role="alert" className={styles.error}>
          {t(`errors.${state.code}`)}
        </p>
      )}
      {done && (
        <div className={styles.result} role="status">
          <div className={styles.text}>
            <p className={styles.code}>{done.code}</p>
            <p className={styles.hint}>
              {t("validUntil", {
                date: format.dateTime(new Date(done.expiresAt), {
                  day: "numeric",
                  month: "long",
                  timeZone: "Europe/Warsaw",
                }),
              })}
            </p>
            <p className={styles.hint}>{t("onlyOnce")}</p>
            {url && (
              <Button type="button" size="sm" variant="ghost" onClick={copy}>
                {copied ? t("copied") : t("copy")}
              </Button>
            )}
          </div>
          <QrSvg value={url} label={t("qrLabel")} className={styles.qr} />
        </div>
      )}
    </div>
  );
}
