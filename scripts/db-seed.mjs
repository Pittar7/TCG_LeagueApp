// Dane startowe do pracy podczas budowy: gra EoA, sklep testowy, liga testowa
// i konta testowe z rolami (przełącznik kont w trybie deweloperskim).
// Skrypt można uruchamiać wielokrotnie: istniejące wiersze tylko aktualizuje.
//
// Uruchomienie: npm run db:seed (po npm run db:migrate)

import postgres from "postgres";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Brak pliku .env.local. Opis w .env.example.");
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

// Konta testowe. Pomocniczy ma rolę na dziś i jutro (jak w dniu turnieju),
// a seed odnawia ten okres przy każdym uruchomieniu.
const TEST_ACCOUNTS = [
  { nickname: "Test Admin", role: "main_admin" },
  { nickname: "Test Organizator", role: "organizer" },
  { nickname: "Test Pomocniczy", role: "helper", window: true },
  { nickname: "Test Gracz A", role: null },
  { nickname: "Test Gracz B", role: null },
];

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

    for (const account of TEST_ACCOUNTS) {
      const [profile] = await tx`
        insert into profiles (nickname, is_test_account) values (${account.nickname}, true)
        on conflict ((lower(nickname))) do update set is_test_account = true
        returning id
      `;
      if (!account.role) continue;
      const shopId = account.role === "main_admin" ? null : shop.id;
      const gameId = account.role === "main_admin" ? null : game.id;
      const today = tx`(now() at time zone 'Europe/Warsaw')::date`;
      const from = account.window ? today : null;
      const to = account.window ? tx`(now() at time zone 'Europe/Warsaw')::date + 1` : null;
      const updated = await tx`
        update role_grants set valid_from = ${from}, valid_to = ${to}
        where profile_id = ${profile.id} and role = ${account.role} and revoked_at is null
        returning id
      `;
      if (updated.length === 0) {
        await tx`
          insert into role_grants (profile_id, role, shop_id, game_id, valid_from, valid_to)
          values (${profile.id}, ${account.role}, ${shopId}, ${gameId}, ${from}, ${to})
        `;
      }
    }
  });

  const [counts] = await sql`
    select
      (select count(*) from games)::int as games,
      (select count(*) from shops)::int as shops,
      (select count(*) from leagues)::int as leagues,
      (select count(*) from profiles where is_test_account)::int as test_accounts
  `;
  console.log(
    `Gotowe. W bazie: gry ${counts.games}, sklepy ${counts.shops}, ligi ${counts.leagues}, konta testowe ${counts.test_accounts}.`,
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
