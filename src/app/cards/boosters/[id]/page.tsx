import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { WitnessBar, WithdrawButton } from "@/components/Booster/BoosterDecision";
import { BoosterQr } from "@/components/Booster/BoosterQr";
import { ClearBoosterDraft } from "@/components/Booster/ClearBoosterDraft";
import { CorrectionDecision } from "@/components/Booster/CorrectionDecision";
import { PhotoGallery } from "@/components/Booster/PhotoGallery";
import { getDb } from "@/db";
import { ownershipConflict } from "@/server/accounts/links";
import { getGame } from "@/games/registry";
import { isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import { boosterCorrectionsOf } from "@/server/boosters/extras";
import {
  awaitsAdmin,
  awaitsWitness,
  canEdit,
  checkCount,
  shortCode,
} from "@/server/boosters/rules";
import {
  boosterHistory,
  boostersInSamePeriod,
  canView,
  canWitness,
  getBooster,
  limitState,
} from "@/server/boosters/service";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Boosters");
  return { title: t("detailTitle") };
}

export default async function BoosterPage({
  params,
  searchParams,
}: PageProps<"/cards/boosters/[id]">) {
  const t = await getTranslations("Boosters");
  return (
    <>
      <BackLink href="/cards/boosters">{t("back")}</BackLink>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <BoosterDetail
          id={params.then((p) => p.id)}
          sent={searchParams.then((p) => p.sent === "1")}
          done={searchParams.then((p) => (typeof p.done === "string" ? p.done : null))}
        />
      </Suspense>
    </>
  );
}

const DONE = [
  "confirmed",
  "to-admin",
  "approved",
  "returned",
  "withdrawn",
  "added",
  "mistake",
  "corrected",
  "correction-approve",
  "correction-reject",
  "correction-withdraw",
] as const;

async function BoosterDetail({
  id,
  sent,
  done,
}: {
  id: Promise<string>;
  sent: Promise<boolean>;
  done: Promise<string | null>;
}) {
  await connection();
  const t = await getTranslations("Boosters");
  const format = await getFormatter();
  const user = await getCurrentUser();
  if (!user) notFound();
  const db = getDb();
  const booster = await getBooster(db, await id);
  if (!booster) notFound();
  const isShopAdmin = await isAllowed("boosters.witness", { shopId: booster.shopId });
  if (!(await canView(db, booster, user.profileId, isShopAdmin))) notFound();

  const own = booster.ownerId === user.profileId;
  // Konto powiązane z właścicielem nie decyduje (12.63): ta sama osoba
  const linked = !own && (await ownershipConflict(db, user.profileId, booster.ownerId)) !== null;
  const samePerson = own || linked;
  const witness =
    awaitsWitness(booster.status) && (await canWitness(db, booster, user.profileId, isShopAdmin));
  const isApprover = await isAllowed("boosters.approve", { shopId: booster.shopId });
  const adminDecides = awaitsAdmin(booster.status) && isApprover && !samePerson;
  // Przy decyzji admina: licznik gracza i jego inne boostery z tego samego okresu
  const adminContext = adminDecides
    ? {
        limit: await limitState(db, { entryId: booster.entryId, seasonId: booster.seasonId }),
        same: await boostersInSamePeriod(db, booster),
      }
    : null;
  const size = getGame(booster.gameSlug)?.boosterSize ?? { min: 1, max: 99 };
  const countState = checkCount(booster.totalCards, booster.packCount, size);
  const history = await boosterHistory(db, booster.id);
  const sentNow = await sent;
  const corrections = await boosterCorrectionsOf(db, booster);
  const openCorrection = corrections.find((c) => c.status === "pending") ?? null;
  const canEnter = !samePerson && (await isAllowed("boosters.enter", { shopId: booster.shopId }));
  const decidesCorrection = openCorrection !== null && !samePerson && isApprover;
  const doneValue = await done;
  const doneKey = DONE.find((d) => d === doneValue);

  return (
    <article
      className={`${styles.page} ${witness || adminDecides || decidesCorrection ? styles.withBar : ""}`}
    >
      {linked && <p className={styles.notice}>{t("linkedNotice")}</p>}
      {sentNow && own && (
        <p role="status" className={styles.sent}>
          {t("sentInfo")}
        </p>
      )}
      {sentNow && own && <ClearBoosterDraft profileId={user.profileId} />}
      {doneKey && (
        <p role="status" className={styles.sent}>
          {t(`done.${doneKey}`)}
        </p>
      )}
      <header className={styles.head}>
        <h1 className={styles.title}>
          {t("detailHeading", { set: booster.setCode, owner: booster.ownerNickname })}
        </h1>
        <p className={styles.meta}>
          <span className={`${styles.status} ${styles[`status-${booster.status}`]}`}>
            {t(`statuses.${booster.status}`)}
          </span>
          <span>
            {booster.leagueName}: {booster.seasonName} · {t("packs", { count: booster.packCount })}{" "}
            · {t("openedOnShort", { date: booster.openedOn })} ·{" "}
            {t("submittedAt", {
              date: format.dateTime(booster.submittedAt, {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </span>
        </p>
        {booster.status === "returned" && booster.returnNote && (
          <p className={styles.returnNote}>
            <strong>{t("returnedWith")}</strong> {booster.returnNote}
          </p>
        )}
        {booster.addedByNickname && (
          <p className={styles.addedByAdmin}>
            <strong>
              {t("addedByAdmin", { nick: booster.addedByNickname, date: booster.openedOn })}
            </strong>
            {booster.adminNote && <> „{booster.adminNote}”</>}
          </p>
        )}
        {booster.needsAdmin && (
          <p className={styles.reason}>
            <strong>
              {t("overLimit")}
              {booster.reasonType && `: ${t(`reasons.${booster.reasonType}`)}`}
            </strong>
            {booster.reasonNote && <> „{booster.reasonNote}”</>}
          </p>
        )}
        {booster.status === "pending_admin" && booster.witnessNickname && (
          <p className={styles.muted}>
            {t("witnessedWaitingAdmin", { nick: booster.witnessNickname })}
          </p>
        )}
        {adminContext && (
          <div className={styles.adminContext}>
            <p>
              {t("ownerCounter", {
                bought: adminContext.limit.counter.bought,
                entitled: adminContext.limit.counter.entitled,
              })}
            </p>
            <p className={styles.muted}>
              {adminContext.same.period
                ? t("samePeriod", {
                    start: adminContext.same.period.start,
                    end: adminContext.same.period.end,
                    count: adminContext.same.others.length,
                  })
                : t("noPeriod")}
            </p>
            {adminContext.same.others.length > 0 && (
              <ul className={styles.sameList}>
                {adminContext.same.others.map((o) => (
                  <li key={o.id}>
                    <Link href={`/cards/boosters/${o.id}`}>
                      {o.day} · {t("packs", { count: o.packs })}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {booster.status === "approved" && booster.adminNickname && booster.needsAdmin && (
          <p className={styles.muted}>{t("approvedBy", { nick: booster.adminNickname })}</p>
        )}
        {booster.status === "approved" && booster.witnessNickname && (
          <p className={styles.muted}>
            {t("confirmedBy", {
              nick: booster.witnessNickname,
              date: booster.witnessedAt
                ? format.dateTime(booster.witnessedAt, { dateStyle: "medium" })
                : "",
            })}
          </p>
        )}
      </header>

      <div className={styles.columns}>
        <section aria-labelledby="photos" className={styles.section}>
          <h2 id="photos" className={styles.heading}>
            {t("photosTitle", { count: booster.photos.length })}
          </h2>
          <PhotoGallery photoIds={booster.photos.map((p) => p.id)} />
        </section>

        <section aria-labelledby="cards" className={styles.section}>
          <h2 id="cards" className={styles.heading}>
            {t("cardsTitle", { total: booster.totalCards, expected: size.max * booster.packCount })}
          </h2>
          {countState !== "ok" && (
            <p className={styles.warning}>
              {countState === "too-few" ? t("tooFewWitness") : t("tooMany")}
            </p>
          )}
          <ul className={styles.cards}>
            {booster.cards.map((c) => (
              <li key={c.cardId} className={styles.card}>
                <span className={styles.count}>{c.count}×</span> {c.name}
              </li>
            ))}
          </ul>
          {own && awaitsWitness(booster.status) && (
            <BoosterQr id={booster.id} code={shortCode(booster.id)} open={sentNow} />
          )}
          {witness && <WitnessBar id={booster.id} />}
          {adminDecides && <WitnessBar id={booster.id} mode="admin" />}
        </section>
      </div>

      {own && canEdit(booster.status) && (
        <div className={styles.ownerActions}>
          <Link href={`/cards/boosters/${booster.id}/edit`} className={styles.editLink}>
            {t("edit")}
          </Link>
          <WithdrawButton id={booster.id} />
        </div>
      )}

      {booster.status === "approved" && !openCorrection && (own || canEnter) && (
        <div className={styles.ownerActions}>
          <Link href={`/cards/boosters/${booster.id}/correct`} className={styles.secondaryLink}>
            {own ? t("mistakeStart") : t("correctStart")}
          </Link>
        </div>
      )}

      {corrections.length > 0 && (
        <section aria-labelledby="corrections" className={styles.section}>
          <h2 id="corrections" className={styles.heading}>
            {t("correctionsTitle")}
          </h2>
          <ul className={styles.corrections}>
            {corrections.map((c) => (
              <li
                key={c.id}
                className={`${styles.correction} ${c.status === "pending" ? styles.correctionOpen : ""}`}
              >
                <p>
                  <strong>
                    {t(`correctionStatus.${c.status}`)}
                    {c.byAdmin
                      ? ` · ${t("correctionByAdmin", { nick: c.requestedByNickname })}`
                      : ` · ${c.requestedByNickname}`}
                  </strong>{" "}
                  <span className={styles.muted}>
                    {format.dateTime(c.createdAt, { dateStyle: "short", timeStyle: "short" })}
                  </span>
                </p>
                <p>„{c.reason}”</p>
                <ul className={styles.changes}>
                  {c.changes.map((ch) => (
                    <li key={ch.cardId}>
                      <span className={ch.delta > 0 ? styles.plus : styles.minus}>
                        {ch.delta > 0 ? `+${ch.delta}` : ch.delta}
                      </span>{" "}
                      {ch.name} ({ch.before} → {ch.after})
                    </li>
                  ))}
                </ul>
                {c.decisionNote && (
                  <p className={styles.muted}>
                    {t("correctionDecision", { nick: c.decidedByNickname ?? "?" })} „
                    {c.decisionNote}”
                  </p>
                )}
                {c.status === "pending" && own && (
                  <CorrectionDecision correctionId={c.id} boosterId={booster.id} mode="owner" />
                )}
              </li>
            ))}
          </ul>
          {decidesCorrection && openCorrection && (
            <CorrectionDecision
              correctionId={openCorrection.id}
              boosterId={booster.id}
              mode="admin"
            />
          )}
        </section>
      )}

      <section aria-labelledby="history" className={styles.section}>
        <h2 id="history" className={styles.heading}>
          {t("historyTitle")}
        </h2>
        <ol className={styles.history}>
          {history.map((h, i) => (
            <li key={i}>
              <time>
                {format.dateTime(h.createdAt, { dateStyle: "short", timeStyle: "short" })}
              </time>{" "}
              {t(`events.${h.action.replace("boosters.", "")}`, { nick: h.actorNickname ?? "?" })}
              {h.note && <span className={styles.muted}> „{h.note}”</span>}
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
