import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NoAccess } from "@/components/NoAccess/NoAccess";
import { getDb } from "@/db";
import { getGame } from "@/games/registry";
import { allowedShops, isAllowed } from "@/server/admin-access";
import { defaultImagesByName } from "@/server/cards/queries";
import {
  getStarter,
  listShops,
  loadCardIndex,
  starterSuggestions,
  type StarterKind,
} from "@/server/starters/service";
import { StarterEditor, type EditorCard } from "./StarterEditor";

const GAME_SLUG = "eoa";

type Props =
  | { mode: "new"; kind: StarterKind }
  | { mode: "edit"; id: Promise<string>; saved: Promise<boolean> };

/**
 * Wczytuje dane do edytora talii startowej i sprawdza uprawnienia. Musi być w Suspense.
 * Oficjalny starter bez uprawnienia do edycji admin widzi tylko do odczytu.
 */
export async function StarterEditorLoader(props: Props) {
  await connection();
  const db = getDb();
  const [canOfficial, shops, inPanel] = await Promise.all([
    isAllowed("starters.official"),
    allowedShops("starters.custom"),
    isAllowed("admin.panel"),
  ]);

  const starter = props.mode === "edit" ? await getStarter(db, await props.id) : null;
  if (props.mode === "edit" && !starter) notFound();
  const kind = starter?.kind ?? (props.mode === "new" ? props.kind : "custom");

  const canEdit =
    kind === "official"
      ? canOfficial
      : shops === "all" || (starter ? shops.includes(starter.shopId ?? "") : shops.length > 0);
  // Oficjalne startery wszyscy admini mogą obejrzeć.
  const canView = canEdit || (kind === "official" && starter !== null && inPanel);
  if (!canView || (props.mode === "new" && !canEdit)) return <NoAccess />;

  const [index, suggestions, allShops] = await Promise.all([
    loadCardIndex(db, GAME_SLUG),
    starterSuggestions(db, GAME_SLUG),
    listShops(db),
  ]);
  const images = await defaultImagesByName(
    db,
    GAME_SLUG,
    index.cards.map((c) => c.name),
  );
  const cards: EditorCard[] = index.cards.map((c) => ({
    id: c.id,
    name: c.name,
    image: images.get(c.name) ?? null,
  }));
  const shopOptions = allShops.filter((s) => shops === "all" || shops.includes(s.id));

  return (
    <StarterEditor
      key={starter?.id ?? `new-${kind}`}
      cards={cards}
      printings={index.printings}
      suggestions={suggestions}
      starterSize={getGame(GAME_SLUG).starterSize}
      shops={shopOptions}
      readOnly={!canEdit}
      saved={props.mode === "edit" ? await props.saved : false}
      initial={{
        id: starter?.id,
        kind,
        shopId: starter?.shopId ?? (kind === "custom" ? (shopOptions[0]?.id ?? null) : null),
        shopName: starter?.shopName ?? null,
        name: starter?.name ?? "",
        description: starter?.description ?? "",
        archived: starter?.archivedAt != null,
        cards: starter?.cards.map((c) => ({ cardId: c.cardId, count: c.count })) ?? [],
      }}
    />
  );
}
