import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { getDb } from "@/db";
import { isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import { warsawToday } from "@/server/auth/permissions";
import { adminEntryTarget, cardsInSets, limitState } from "@/server/boosters/service";
import { defaultImagesByName } from "@/server/cards/queries";
import { BoosterEditor } from "./BoosterEditor";

/** Formularz boostera wpisywanego przez admina za gracza (zaległy albo gracza bez konta). */
export async function AdminBoosterLoader({ entryId }: { entryId: Promise<string> }) {
  await connection();
  const t = await getTranslations("Boosters");
  const db = getDb();
  const target = await adminEntryTarget(db, await entryId);
  if (!target) return <p>{t("adminNoTarget")}</p>;
  if (!(await isAllowed("boosters.enter", { shopId: target.shopId }))) return <NoAccess />;
  const user = await getCurrentUser();
  if (user?.profileId === target.profileId) return <p>{t("errors.own-booster")}</p>;

  const limit = await limitState(db, { entryId: target.entryId, seasonId: target.seasonId });
  const cardList = await cardsInSets(
    db,
    target.sets.map((s) => s.id),
  );
  const images = await defaultImagesByName(
    db,
    target.gameSlug,
    cardList.map((c) => c.name),
  );
  return (
    <BoosterEditor
      admin={{ playerNickname: target.nickname, minDate: target.seasonStart, today: warsawToday() }}
      seasons={[
        {
          entryId: target.entryId,
          label: `${target.leagueName}: ${target.seasonName}`,
          boosterSize: target.boosterSize,
          sets: target.sets,
          limit: {
            entitled: limit.counter.entitled,
            bought: limit.counter.bought,
            available: limit.counter.available,
            nextStart: limit.counter.nextStart,
            period: limit.period,
            packsInPeriod: limit.packsInPeriod,
          },
        },
      ]}
      cards={cardList.map((c) => ({ ...c, image: images.get(c.name) ?? null }))}
    />
  );
}
