import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/db";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { canEdit } from "@/server/boosters/rules";
import { boosterSeasons, cardsInSets, getBooster, limitState } from "@/server/boosters/service";
import { defaultImagesByName } from "@/server/cards/queries";
import { BoosterEditor } from "./BoosterEditor";

/** Dane do formularza boostera: sezony gracza, karty ich dodatków, przy poprawce obecny wpis. */
export async function BoosterEditorLoader(
  props: { mode: "new" } | { mode: "edit"; id: Promise<string> },
) {
  await connection();
  const t = await getTranslations("Boosters");
  const user = await getCurrentUser();
  if (!user) return <p>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>;
  const db = getDb();
  const booster = props.mode === "edit" ? await getBooster(db, await props.id) : null;
  if (props.mode === "edit" && (!booster || booster.ownerId !== user.profileId)) notFound();
  if (booster && !canEdit(booster.status)) return <p>{t("cannotEdit")}</p>;

  const seasons = (await boosterSeasons(db, user.profileId)).filter(
    (s) => !booster || s.entryId === booster.entryId,
  );
  if (seasons.length === 0) return <p>{t("noSeason")}</p>;
  // Licznik i okres: nowy booster liczy się dziś, poprawiany według dnia dodania (bez siebie)
  const limits = new Map(
    await Promise.all(
      seasons.map(async (s) => {
        const state = await limitState(db, {
          entryId: s.entryId,
          seasonId: s.seasonId,
          day: booster?.openedOn,
          exclude: booster ? { id: booster.id, createdAt: booster.createdAt } : undefined,
        });
        return [s.entryId, state] as const;
      }),
    ),
  );
  const setIds = [...new Set(seasons.flatMap((s) => s.sets.map((x) => x.id)))];
  const cardList = await cardsInSets(db, setIds);
  const gameSlug = seasons[0].gameSlug;
  const images = await defaultImagesByName(
    db,
    gameSlug,
    cardList.map((c) => c.name),
  );

  return (
    <BoosterEditor
      profileId={user.profileId}
      seasons={seasons.map((s) => ({
        entryId: s.entryId,
        label: `${s.leagueName}: ${s.seasonName}`,
        boosterSize: s.boosterSize,
        sets: s.sets,
        limit: {
          entitled: limits.get(s.entryId)!.counter.entitled,
          bought: limits.get(s.entryId)!.counter.bought,
          available: limits.get(s.entryId)!.counter.available,
          nextStart: limits.get(s.entryId)!.counter.nextStart,
          period: limits.get(s.entryId)!.period,
          packsInPeriod: limits.get(s.entryId)!.packsInPeriod,
        },
      }))}
      cards={cardList.map((c) => ({ ...c, image: images.get(c.name) ?? null }))}
      initial={
        booster
          ? {
              id: booster.id,
              entryId: booster.entryId,
              setId: booster.setId,
              packCount: booster.packCount,
              cards: booster.cards.map((c) => ({ cardId: c.cardId, count: c.count })),
              photoIds: booster.photos.map((p) => p.id),
              reasonType: booster.reasonType,
              reasonNote: booster.reasonNote,
            }
          : undefined
      }
    />
  );
}
