import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminForm } from "@/components/AdminForm/AdminForm";
import f from "@/components/AdminForm/AdminForm.module.css";
import { SectionIntro } from "@/components/SectionIntro/SectionIntro";
import { createRequestAction, withdrawRequestAction } from "./extras-actions";
import { activeGrants, latestRequests } from "@/server/boosters/extras";
import { matchesCode } from "@/server/boosters/rules";
import { getDb } from "@/db";
import { allowedShops } from "@/server/admin-access";
import { waitingEntries } from "@/server/accounts/settings";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import {
  boosterSeasons,
  boostersToApprove,
  boostersToWitness,
  limitState,
  myBoosters,
  type BoosterListItem,
} from "@/server/boosters/service";
import sectionStyles from "../section.module.css";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CardsNav");
  return { title: t("boosters") };
}

export default async function BoostersPage({ searchParams }: PageProps<"/cards/boosters">) {
  const t = await getTranslations("Pages.cards");
  const nav = await getTranslations("CardsNav");
  const b = await getTranslations("Boosters");
  return (
    <section aria-label={nav("boosters")} className={sectionStyles.section}>
      <SectionIntro>{t("intro.boosters")}</SectionIntro>
      <Suspense fallback={<p>{b("loading")}</p>}>
        <BoosterLists code={searchParams.then((p) => (typeof p.code === "string" ? p.code : ""))} />
      </Suspense>
    </section>
  );
}

async function BoosterLists({ code }: { code: Promise<string> }) {
  await connection();
  const t = await getTranslations("Boosters");
  const user = await getCurrentUser();
  if (!user) return <p>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>;
  const db = getDb();
  const [seasons, mine, adminShops, approveShops] = await Promise.all([
    boosterSeasons(db, user.profileId),
    myBoosters(db, user.profileId),
    allowedShops("boosters.witness"),
    allowedShops("boosters.approve"),
  ]);
  const [toWitness, toApprove, limits] = await Promise.all([
    boostersToWitness(db, user.profileId, adminShops),
    boostersToApprove(db, user.profileId, approveShops),
    Promise.all(
      seasons.map(async (s) => ({
        season: s,
        state: await limitState(db, { entryId: s.entryId, seasonId: s.seasonId }),
      })),
    ),
  ]);

  const wantedCode = (await code).trim().slice(0, 12);
  const witnessMatches = wantedCode ? toWitness.filter((b) => matchesCode(b.id, wantedCode)) : [];
  const entryIds = seasons.map((s) => s.entryId);
  const [grants, requests, waiting] = await Promise.all([
    activeGrants(db, entryIds),
    latestRequests(db, entryIds),
    // Bez sezonu z boosterami: czy zgłoszenie czeka na zatwierdzenie (12.69)
    seasons.length === 0 ? waitingEntries(db, user.profileId) : Promise.resolve([]),
  ]);

  return (
    <div className={styles.lists}>
      {seasons.length > 0 ? (
        <Link href="/cards/boosters/new" className={styles.addLink}>
          {t("add")}
        </Link>
      ) : waiting.length > 0 ? (
        <section className={styles.join} aria-labelledby="join-title">
          <h2 id="join-title">{t("waitingTitle")}</h2>
          <p>
            {t("waitingText", {
              seasons: waiting.map((w) => `${w.leagueName}: ${w.seasonName}`).join(", "),
            })}
          </p>
        </section>
      ) : (
        <section className={styles.join} aria-labelledby="join-title">
          <h2 id="join-title">{t("joinTitle")}</h2>
          <p>{t("noSeason")}</p>
          <Link href="/leagues" className={styles.addLink}>
            {t("joinLeague")}
          </Link>
        </section>
      )}

      {limits.map(({ season, state }) => (
        <details key={season.entryId} className={styles.counter}>
          <summary>
            {seasons.length > 1 && `${season.leagueName}: ${season.seasonName} · `}
            <strong>
              {t("counter", {
                bought: state.counter.bought,
                entitled: state.counter.entitled,
                available: state.counter.available,
              })}
            </strong>
          </summary>
          <p className={styles.muted}>
            {t("counterDetails", { periods: state.counter.startedPeriods })}{" "}
            {state.period
              ? t("currentPeriod", {
                  start: state.period.start,
                  end: state.period.end,
                  qty: state.period.qty,
                })
              : t("noCurrentPeriod")}{" "}
            {state.counter.nextStart && t("nextPeriod", { date: state.counter.nextStart })}
          </p>
          {grants.filter((g) => g.entryId === season.entryId).length > 0 && (
            <ul className={styles.grants}>
              {grants
                .filter((g) => g.entryId === season.entryId)
                .map((g) => (
                  <li key={g.id}>
                    {t("grantLine", { qty: g.qty, source: t(`grantSources.${g.source}`) })}
                    {g.note && ` „${g.note}”`}
                  </li>
                ))}
            </ul>
          )}
          <RequestBox
            entryId={season.entryId}
            request={requests.find((r) => r.entryId === season.entryId)}
          />
        </details>
      ))}

      {(approveShops === "all" || approveShops.length > 0) && (
        <section aria-labelledby="to-approve" className={styles.section}>
          <h2 id="to-approve" className={styles.heading}>
            {t("toApproveTitle", { count: toApprove.length })}
          </h2>
          {toApprove.length === 0 ? (
            <p className={styles.muted}>{t("toApproveEmpty")}</p>
          ) : (
            <BoosterList items={toApprove} showOwner />
          )}
        </section>
      )}

      {(toWitness.length > 0 ||
        adminShops === "all" ||
        adminShops.length > 0 ||
        seasons.length > 0) && (
        <section aria-labelledby="to-witness" className={styles.section}>
          <h2 id="to-witness" className={styles.heading}>
            {t("toWitnessTitle", { count: toWitness.length })}
          </h2>
          <form method="get" action="/cards/boosters" className={styles.findForm}>
            <label className={f.field}>
              <span>{t("findByCode")}</span>
              <input
                name="code"
                defaultValue={wantedCode}
                maxLength={12}
                autoComplete="off"
                autoCapitalize="characters"
                className={f.input}
                placeholder="AB12CD"
              />
            </label>
            <button type="submit" className={styles.findButton}>
              {t("findButton")}
            </button>
          </form>
          {wantedCode && (
            <p className={styles.muted}>
              {witnessMatches.length === 0
                ? t("findNone")
                : t("findFound", { count: witnessMatches.length })}
            </p>
          )}
          {witnessMatches.length === 0 && !wantedCode ? (
            toWitness.length === 0 ? (
              <p className={styles.muted}>{t("toWitnessEmpty")}</p>
            ) : (
              <BoosterList items={toWitness} showOwner />
            )
          ) : (
            <BoosterList items={witnessMatches} showOwner />
          )}
        </section>
      )}

      <section aria-labelledby="mine" className={styles.section}>
        <h2 id="mine" className={styles.heading}>
          {t("mineTitle")}
        </h2>
        {mine.length === 0 ? (
          <p className={styles.muted}>{t("mineEmpty")}</p>
        ) : (
          <BoosterList items={mine} />
        )}
      </section>
    </div>
  );
}

async function BoosterList({
  items,
  showOwner = false,
}: {
  items: BoosterListItem[];
  showOwner?: boolean;
}) {
  const t = await getTranslations("Boosters");
  const format = await getFormatter();
  return (
    <ul className={styles.list}>
      {items.map((b) => (
        <li key={b.id}>
          <Link href={`/cards/boosters/${b.id}`} className={styles.item}>
            <span className={styles.itemMain}>
              <strong>
                {showOwner
                  ? b.ownerNickname
                  : `${b.setCode} · ${t("packs", { count: b.packCount })}`}
              </strong>
              <span className={`${styles.status} ${styles[`status-${b.status}`]}`}>
                {t(`statuses.${b.status}`)}
              </span>
              {b.addedByAdmin && (
                <span className={styles.adminBadge}>{t("addedByAdminShort")}</span>
              )}
            </span>
            <span className={styles.muted}>
              {showOwner && `${b.setCode} · ${t("packs", { count: b.packCount })} · `}
              {t("cardsCount", { count: b.totalCards })} · {b.leagueName}: {b.seasonName} ·{" "}
              {format.dateTime(b.submittedAt, { dateStyle: "short", timeStyle: "short" })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Prośba o dodatkowe boostery: formularz albo status ostatniej prośby. */
async function RequestBox({
  entryId,
  request,
}: {
  entryId: string;
  request?: Awaited<ReturnType<typeof latestRequests>>[number];
}) {
  const t = await getTranslations("Boosters");
  if (request?.status === "pending") {
    return (
      <div className={styles.request}>
        <p>
          {t("requestPending", { qty: request.qty })} „{request.reason}”
        </p>
        <AdminForm
          action={withdrawRequestAction}
          messages="BoosterExtras"
          submit={t("requestWithdraw")}
          variant="secondary"
          inline
        >
          <input type="hidden" name="requestId" value={request.id} />
        </AdminForm>
      </div>
    );
  }
  return (
    <div className={styles.request}>
      {request && request.status !== "withdrawn" && (
        <p className={styles.muted}>
          {request.status === "approved"
            ? t("requestApproved", { qty: request.grantedQty ?? request.qty })
            : t("requestRejected")}
          {request.decisionNote && ` „${request.decisionNote}”`}
        </p>
      )}
      <details>
        <summary className={styles.requestSummary}>{t("requestStart")}</summary>
        <AdminForm action={createRequestAction} messages="BoosterExtras" submit={t("requestSend")}>
          <input type="hidden" name="entryId" value={entryId} />
          <div className={f.grid}>
            <label className={f.field}>
              <span>{t("requestQty")}</span>
              <input
                type="number"
                name="qty"
                min={1}
                max={10}
                defaultValue={1}
                required
                className={f.input}
              />
            </label>
            <label className={f.field}>
              <span>{t("requestReason")}</span>
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={2}
                className={f.input}
                placeholder={t("requestReasonPlaceholder")}
              />
            </label>
          </div>
        </AdminForm>
      </details>
    </div>
  );
}
