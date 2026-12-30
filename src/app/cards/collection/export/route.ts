// Eksport kolekcji: TXT („3x Nazwa”, do wczytania w deckbuilderach) albo CSV do Excela.
// Tylko własna kolekcja zalogowanego gracza.

import { getTranslations } from "next-intl/server";

import { getDb } from "@/db";
import { getCurrentUser } from "@/server/auth/current-user";
import { exportCsv, exportText } from "@/server/collection/progress";
import { myCollectionEntries, ownedCounts, seasonCards } from "@/server/collection/service";

function fileName(text: string) {
  return (
    text
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .toLowerCase() || "kolekcja"
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const entries = await myCollectionEntries(getDb(), user.profileId);
  const entry = entries.find((e) => e.entryId === url.searchParams.get("entry"));
  if (!entry) return new Response("Not found", { status: 404 });

  const [{ items }, owned] = await Promise.all([
    seasonCards(getDb(), entry),
    ownedCounts(getDb(), entry.entryId),
  ]);
  // Do eksportu trafiają wszystkie posiadane karty, także spoza dozwolonych dodatków.
  const known = new Map(items.map((i) => [i.name, i]));
  const list = [...owned].map(([name, count]) => {
    const item = known.get(name);
    return {
      name,
      count,
      colors: item?.colors ?? [],
      cardType: item?.cardType ?? "",
      rarity: item?.rarity ?? "",
    };
  });

  const base = fileName(`${entry.leagueName} ${entry.seasonName}`);
  if (url.searchParams.get("format") === "csv") {
    const t = await getTranslations("Collection.csv");
    // BOM: Excel otwiera wtedy polskie znaki poprawnie.
    const body = `\uFEFF${exportCsv(list, [t("name"), t("count"), t("colors"), t("type"), t("rarity")])}`;
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
      },
    });
  }
  return new Response(`${exportText(list)}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${base}.txt"`,
    },
  });
}
