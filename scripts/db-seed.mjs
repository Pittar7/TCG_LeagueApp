// Dane startowe do pracy podczas budowy: gra EoA, sklep testowy i liga testowa.
// Skrypt można uruchamiać wielokrotnie: istniejące wiersze tylko aktualizuje.
//
// Uruchomienie: npm run db:seed (po npm run db:migrate)

import postgres from "postgres";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Brak pliku .env.local. Instrukcja: docs/development.md, sekcja „Baza danych”.");
  process.exit(1);
}

if (process.env.NODE_ENV === "production") {
  console.error("Dane testowe nie trafiają do bazy produkcyjnej.");
  process.exit(1);
}

const url = process.env.DIRECT_URL;
if (!url) {
  console.error("Brak DIRECT_URL w .env.local.");
  process.exit(1);
}

const GAME = { slug: "eoa", name: "Echoes of Astra" };
const SHOP = { slug: "sklep-testowy", name: "Sklep testowy" };
const LEAGUE = { slug: "liga-eoa", name: "Liga EoA" };

const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });

try {
  await sql.begin(async (tx) => {
    const [game] = await tx`
      insert into games (slug, name) values (${GAME.slug}, ${GAME.name})
      on conflict (slug) do update set name = excluded.name
      returning id
    `;
    const [shop] = await tx`
      insert into shops (slug, name) values (${SHOP.slug}, ${SHOP.name})
      on conflict (slug) do update set name = excluded.name
      returning id
    `;
    await tx`
      insert into leagues (shop_id, game_id, slug, name)
      values (${shop.id}, ${game.id}, ${LEAGUE.slug}, ${LEAGUE.name})
      on conflict (shop_id, slug) do update set name = excluded.name, game_id = excluded.game_id
    `;
  });

  const [counts] = await sql`
    select
      (select count(*) from games)::int as games,
      (select count(*) from shops)::int as shops,
      (select count(*) from leagues)::int as leagues
  `;
  console.log(
    `Gotowe. W bazie: gry ${counts.games}, sklepy ${counts.shops}, ligi ${counts.leagues}.`,
  );
} catch (error) {
  if (error.code === "42P01") {
    console.error("Brak tabel w bazie. Najpierw uruchom: npm run db:migrate");
  } else {
    console.error(`Nie udało się wpisać danych: ${error.message}`);
  }
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
