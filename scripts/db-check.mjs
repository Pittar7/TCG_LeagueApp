// Sprawdza połączenie z bazą danych oboma adresami z .env.local.
// Nie wypisuje haseł ani pełnych adresów.
//
// Uruchomienie: npm run db:check

import postgres from "postgres";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error(
    "Brak pliku .env.local. Skopiuj .env.example jako .env.local i uzupełnij wartości.",
  );
  process.exit(1);
}

// Oczekiwany port dla każdej zmiennej (Supabase: 6543 Transaction pooler, 5432 Session pooler).
const TARGETS = [
  { name: "DATABASE_URL", expectedPort: "6543", label: "aplikacja (Transaction pooler)" },
  { name: "DIRECT_URL", expectedPort: "5432", label: "migracje (Session pooler)" },
];

function describe(url) {
  // Zwraca tylko port i nazwę bazy, bez użytkownika, hasła i hosta.
  try {
    const parsed = new URL(url);
    return { port: parsed.port || "5432", database: parsed.pathname.slice(1) };
  } catch {
    return null;
  }
}

async function check({ name, expectedPort, label }) {
  const url = process.env[name];
  console.log(`\n${name}: ${label}`);

  if (!url) {
    console.log("  x brak wartości w .env.local");
    return false;
  }
  const placeholder = url.match(/\[YOUR-[^\]]*\]/);
  if (placeholder) {
    console.log(`  x w adresie zostało ${placeholder[0]}, wpisz w to miejsce hasło do bazy`);
    return false;
  }
  const info = describe(url);
  if (!info) {
    console.log("  x to nie jest poprawny adres postgresql://...");
    return false;
  }
  if (info.port !== expectedPort) {
    console.log(
      `  ! port ${info.port}, oczekiwano ${expectedPort}. Sprawdź, czy to właściwy typ połączenia.`,
    );
  }

  const sql = postgres(url, {
    prepare: false,
    max: 1,
    max_pipeline: 1,
    connect_timeout: 10,
    query_timeout: 15,
  });
  try {
    const [row] = await sql`
      select current_setting('server_version') as version, now() as server_time, current_user as role
    `;
    console.log(`  ok  PostgreSQL ${row.version}, baza „${info.database}”, rola ${row.role}`);
    console.log(`      czas serwera: ${row.server_time.toISOString()}`);
    return true;
  } catch (error) {
    console.log(`  x połączenie nieudane: ${error.code ?? ""} ${error.message}`);
    return false;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

let allOk = true;
for (const target of TARGETS) {
  allOk = (await check(target)) && allOk;
}

// Każda tabela musi mieć włączony RLS (ADR 0008). Sprawdzamy przez DIRECT_URL.
if (allOk) {
  const sql = postgres(process.env.DIRECT_URL, { prepare: false, max: 1, connect_timeout: 10 });
  try {
    const tables = await sql`
      select c.relname as name, c.relrowsecurity as rls
      from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      order by c.relname
    `;
    const withoutRls = tables.filter((t) => !t.rls).map((t) => t.name);
    console.log(`\nTabele w schemacie public: ${tables.length}`);
    if (withoutRls.length > 0) {
      console.log(`  x bez RLS: ${withoutRls.join(", ")}`);
      allOk = false;
    } else if (tables.length > 0) {
      console.log("  ok  wszystkie mają włączony RLS");
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

console.log(allOk ? "\nPołączenie z bazą działa." : "\nSą problemy, szczegóły wyżej.");
process.exitCode = allOk ? 0 : 1;
