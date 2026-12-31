import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BackLink } from "@/components/BackLink/BackLink";
import { CorrectionEditor } from "@/components/Booster/CorrectionEditor";
import { getDb } from "@/db";
import { ownershipConflict } from "@/server/accounts/links";
import { getGame } from "@/games/registry";
import { isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import { pendingCorrection } from "@/server/boosters/extras";
import { cardsInSets, getBooster } from "@/server/boosters/service";
import { defaultImagesByName } from "@/server/cards/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Boosters");
  return { title: t("correctTitle") };
}

export default async function CorrectBoosterPage({
  params,
}: PageProps<"/cards/boosters/[id]/correct">) {
  const t = await getTranslations("Boosters");
  const id = params.then((p) => p.id);
  return (
    <>
      <BackLink href="/cards/boosters">{t("back")}</BackLink>
      <h1>{t("correctTitle")}</h1>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <CorrectionLoader id={id} />
      </Suspense>
    </>
  );
}

/** Właściciel zgłasza pomyłkę; admin sklepu (boosters.enter) poprawia od razu. */
async function CorrectionLoader({ id }: { id: Promise<string> }) {
  await connection();
  const t = await getTranslations("Boosters");
  const user = await getCurrentUser();
  if (!user) notFound();
  const db = getDb();
  const booster = await getBooster(db, await id);
  if (!booster) notFound();
  const own = booster.ownerId === user.profileId;
  const admin =
    !own &&
    !(await ownershipConflict(db, user.profileId, booster.ownerId)) &&
    (await isAllowed("boosters.enter", { shopId: booster.shopId }));
  if (!own && !admin) notFound();
  if (booster.status !== "approved") return <p>{t("correctOnlyApproved")}</p>;
  if (await pendingCorrection(db, booster.id)) return <p>{t("errors.pending-correction")}</p>;

  const setCards = (await cardsInSets(db, [booster.setId])).map(({ id: cardId, name }) => ({
    id: cardId,
    name,
  }));
  const images = await defaultImagesByName(
    db,
    booster.gameSlug,
    setCards.map((c) => c.name),
  );
  return (
    <CorrectionEditor
      boosterId={booster.id}
      mode={admin ? "admin" : "player"}
      cards={setCards.map((c) => ({ ...c, image: images.get(c.name) ?? null }))}
      initial={booster.cards.map((c) => ({ cardId: c.cardId, count: c.count }))}
      packCount={booster.packCount}
      boosterSize={getGame(booster.gameSlug)?.boosterSize ?? { min: 1, max: 99 }}
    />
  );
}
