import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { getDb } from "@/db";
import { accountOverview } from "@/server/accounts/settings";
import { getCurrentUser } from "@/server/auth/current-user";
import { LockNote } from "../LockNote";
import { SignInHint } from "../SignInHint";
import { changeGameIdsAction } from "../settings-actions";
import styles from "../account.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountNav");
  return { title: t("games") };
}

/** Konto → Moje gry: ID i nick z oficjalnej aplikacji, osobno dla każdej gry (10.6). */
export default async function AccountGamesPage() {
  const t = await getTranslations("AccountGames");
  return (
    <div className={styles.page}>
      <p className={styles.muted}>{t("lead")}</p>
      <Suspense>
        <GamesList />
      </Suspense>
    </div>
  );
}

async function GamesList() {
  const user = await getCurrentUser();
  if (!user) return <SignInHint />;
  const t = await getTranslations("AccountGames");
  const { games } = await accountOverview(getDb(), user.profileId);
  if (games.length === 0) return <p className={styles.muted}>{t("none")}</p>;

  return games.map((game) => (
    <section key={game.gameId} className={styles.section} aria-label={game.gameName}>
      <h2>{game.gameName}</h2>
      {game.officialId ? (
        <p className={styles.muted}>{t("ruleChange")}</p>
      ) : (
        <p className={styles.muted}>{t("ruleFirst")}</p>
      )}
      {game.lockedBy.length > 0 ? (
        <>
          <p className={styles.current}>
            {game.officialId}
            {game.officialNick && ` (${game.officialNick})`}
          </p>
          <LockNote entries={game.lockedBy} message="AccountGames.locked" />
        </>
      ) : (
        <AdminForm action={changeGameIdsAction} messages="AccountGames" submit={t("save")}>
          <input type="hidden" name="gameId" value={game.gameId} />
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("officialId")}</span>
              <input
                name="officialId"
                defaultValue={game.officialId ?? ""}
                required
                maxLength={40}
                className={f.input}
              />
            </label>
            <label className={f.field}>
              <span>{t("officialNick")}</span>
              <input
                name="officialNick"
                defaultValue={game.officialNick ?? ""}
                maxLength={40}
                className={f.input}
              />
            </label>
          </div>
        </AdminForm>
      )}
    </section>
  ));
}
