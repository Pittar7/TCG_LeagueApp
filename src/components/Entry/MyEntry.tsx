import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/db";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { entriesOpen, entryView } from "@/server/entries/rules";
import { getMyEntry } from "@/server/entries/service";
import type { SeasonDetail } from "@/server/seasons/service";
import { ChooseStarterForm, WithdrawButton } from "./EntryActions";
import styles from "./Entry.module.css";

type Props = {
  season: SeasonDetail;
  joinHref: string;
  starters: { id: string; name: string }[];
};

/** „Twoje zgłoszenie” na stronie ligi. Czyta użytkownika, więc musi być w Suspense. */
export async function MyEntry({ season, joinHref, starters }: Props) {
  const t = await getTranslations("Entry");
  const user = await getCurrentUser();
  const open = entriesOpen(season.status);

  if (!user) {
    if (!open) return null;
    return (
      <section className={styles.box} aria-labelledby="my-entry">
        <h2 id="my-entry" className={styles.title}>
          {t("title")}
        </h2>
        <p>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>
      </section>
    );
  }

  const entry = await getMyEntry(getDb(), season.id, user.profileId);
  const view = entryView(entry);
  if (view === "none" && !open) return null;

  return (
    <section className={styles.box} aria-labelledby="my-entry">
      <h2 id="my-entry" className={styles.title}>
        {t("title")}
      </h2>
      {(view === "none" || view === "withdrawn" || view === "rejected") && (
        <>
          {view === "rejected" && (
            <p className={styles.warning}>
              {t("rejected")}
              {entry?.decisionNote && ` ${t("note", { note: entry.decisionNote })}`}
            </p>
          )}
          {view === "withdrawn" && <p className={styles.muted}>{t("withdrawn")}</p>}
          {open ? (
            <>
              <p>{season.status === "active" ? t("joinActive") : t("joinOpen")}</p>
              <Link href={joinHref} className={styles.primaryLink}>
                {t("join")}
              </Link>
            </>
          ) : (
            <p className={styles.muted}>{t("closed")}</p>
          )}
        </>
      )}
      {view === "pending" && entry && (
        <>
          <p className={styles.status}>{t("pending")}</p>
          <p className={styles.muted}>
            {entry.starterName ? t("withStarter", { name: entry.starterName }) : t("noStarter")}
          </p>
          <WithdrawButton entryId={entry.id} />
        </>
      )}
      {view === "choose-starter" && entry && (
        <>
          <p className={styles.status}>{t("approvedCandidate")}</p>
          {entry.starterStatus === "returned" && (
            <p className={styles.warning}>
              {t("starterReturned")}
              {entry.starterNote && ` ${t("note", { note: entry.starterNote })}`}
            </p>
          )}
          {open ? (
            <ChooseStarterForm entryId={entry.id} starters={starters} />
          ) : (
            <p className={styles.muted}>{t("closed")}</p>
          )}
        </>
      )}
      {view === "starter-pending" && entry && (
        <p className={styles.status}>{t("starterPending", { name: entry.starterName ?? "" })}</p>
      )}
      {view === "player" && entry && (
        <p className={styles.status}>{t("player", { name: entry.starterName ?? "" })}</p>
      )}
      {view === "spectator" && <p className={styles.status}>{t("spectator")}</p>}
    </section>
  );
}
