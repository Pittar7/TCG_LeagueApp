import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/db";
import { getCurrentUser, testAccountsEnabled } from "@/server/auth/current-user";
import { defaultImagesByName } from "@/server/cards/queries";
import { getDeck } from "@/server/decks/service";
import { loadCardIndex } from "@/server/starters/service";
import { DeckEditor } from "./DeckEditor";

const GAME_SLUG = "eoa";

/** Dane do edytora talii. Tylko własne talie. Musi być w Suspense. */
export async function DeckEditorLoader(
  props: { mode: "new" } | { mode: "edit"; id: Promise<string>; saved: Promise<boolean> },
) {
  await connection();
  const t = await getTranslations("Decks");
  const user = await getCurrentUser();
  if (!user) return <p>{testAccountsEnabled() ? t("signInTest") : t("signInLater")}</p>;
  const db = getDb();
  const deck = props.mode === "edit" ? await getDeck(db, await props.id, user.profileId) : null;
  if (props.mode === "edit" && !deck) notFound();

  const index = await loadCardIndex(db, GAME_SLUG);
  const images = await defaultImagesByName(
    db,
    GAME_SLUG,
    index.cards.map((c) => c.name),
  );
  return (
    <DeckEditor
      key={deck?.id ?? "new"}
      cards={index.cards.map((c) => ({
        id: c.id,
        name: c.name,
        image: images.get(c.name) ?? null,
      }))}
      printings={index.printings}
      saved={props.mode === "edit" ? await props.saved : false}
      initial={{
        id: deck?.id,
        name: deck?.name ?? "",
        notes: deck?.notes ?? "",
        main: deck?.main ?? [],
        sideboard: deck?.sideboard ?? [],
      }}
    />
  );
}
