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

// Przykładowy oficjalny starter (lista z astraset.pro). Wpisywany tylko wtedy,
// gdy wszystkie karty są już w bazie (po imporcie kart) i startera jeszcze nie ma.
const UNITY_STARTER = {
  name: "Unity Starter Deck",
  description: "Lux i Terra",
  cards: [
    [2, "Banner Squire"],
    [1, "Sylvan Trainee"],
    [2, "Concord Strategist"],
    [2, "Kitsune Blademaiden"],
    [2, "Sentinel Trooper"],
    [2, "Bladewolf Templar"],
    [1, "Brynn, the Destroyer"],
    [2, "Farsight Operative"],
    [2, "Frontline Officer"],
    [2, "Grove Shaman"],
    [2, "Nekora Medic"],
    [2, "Aegis Guardian"],
    [1, "Selena, Voice of Unity"],
    [1, "Vanguard Mech"],
    [1, "Celeste, Concord Paladin"],
    [2, "Elorhain Elite Guard"],
    [2, "Armored Carrier"],
    [2, "Smokescreen"],
    [2, "Last Stand"],
    [3, "Swift Acrobatics"],
    [2, "Artillery Barrage"],
    [2, "Community Effort"],
    [2, "Suppression"],
    [2, "Entangling Wilds"],
    [2, "Hallowed Sanctum"],
    [2, "Moonwhisper Heirloom"],
    [2, "Vanguard Power Suit"],
  ],
};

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

  const starterMessage = await sql.begin(async (tx) => {
    const [game] = await tx`select id from games where slug = ${GAME.slug}`;
    const [existing] = await tx`
      select id from starters
      where game_id = ${game.id} and shop_id is null and lower(name) = lower(${UNITY_STARTER.name})
    `;
    if (existing) return `${UNITY_STARTER.name}: już jest.`;
    const names = UNITY_STARTER.cards.map(([, name]) => name);
    const found =
      await tx`select id, name from cards where game_id = ${game.id} and name in ${tx(names)}`;
    const ids = new Map(found.map((c) => [c.name, c.id]));
    const missing = names.filter((name) => !ids.has(name));
    if (missing.length > 0) {
      return `${UNITY_STARTER.name}: pominięty, brak kart w bazie (${missing.length}). Najpierw zaimportuj karty.`;
    }
    const [starter] = await tx`
      insert into starters (game_id, kind, name, description)
      values (${game.id}, 'official', ${UNITY_STARTER.name}, ${UNITY_STARTER.description})
      returning id
    `;
    for (const [count, name] of UNITY_STARTER.cards) {
      await tx`insert into starter_cards (starter_id, card_id, count) values (${starter.id}, ${ids.get(name)}, ${count})`;
    }
    return `${UNITY_STARTER.name}: dodany.`;
  });
  console.log(starterMessage);

  // Sezon testowy w zapisach: wszystkie dodatki i oficjalne startery. Tylko gdy liga nie ma sezonu.
  const seasonMessage = await sql.begin(async (tx) => {
    const [league] = await tx`
      select l.id, l.game_id from leagues l join shops s on s.id = l.shop_id
      where s.slug = ${SHOP.slug} and l.slug = ${LEAGUE.slug}
    `;
    const [existing] = await tx`select id from seasons where league_id = ${league.id} limit 1`;
    if (existing) return "Sezon testowy: liga ma już sezon.";
    const [season] = await tx`
      insert into seasons (league_id, name, status, rules_md)
      values (${league.id}, 'Sezon testowy', 'registration',
        ${"## Zasady testowe\n\n- wygrana: 3 punkty\n- remis: 1 punkt\n- przegrana: 0 punktów"})
      returning id
    `;
    await tx`
      insert into season_sets (season_id, set_id)
      select ${season.id}, id from card_sets where game_id = ${league.game_id}
    `;
    await tx`
      insert into season_starters (season_id, starter_id)
      select ${season.id}, id from starters
      where game_id = ${league.game_id} and kind = 'official' and archived_at is null
    `;
    return "Sezon testowy: dodany (zapisy).";
  });
  console.log(seasonMessage);

  // Regulamin testowy sklepu, gdy sklep nie ma żadnego.
  const [termsSet] = await sql`
    update shops set terms_md = ${"## Regulamin testowy\n\n- Gramy fair play.\n- Boostery otwieramy przy świadku."}, terms_updated_at = now()
    where slug = ${SHOP.slug} and terms_md = ''
    returning id
  `;
  console.log(
    termsSet ? "Regulamin testowy: dodany." : "Regulamin testowy: sklep ma już regulamin.",
  );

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
