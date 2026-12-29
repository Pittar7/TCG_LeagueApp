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
  if (url.includes("[YOUR-PASSWORD]")) {
    console.log("  x w adresie zostało [YOUR-PASSWORD], wpisz hasło do bazy");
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

console.log(
  allOk ? "\nPołączenie z bazą działa." : "\nSą problemy z połączeniem, szczegóły wyżej.",
);
process.exitCode = allOk ? 0 : 1;
