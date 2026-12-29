// Nadaje rolę admina głównego profilowi o podanym nicku (specyfikacja 12.31).
// W aplikacji nie ma przycisku do nadania sobie roli: pierwszy admin powstaje tym skryptem.
// Wpis trafia do logu zmian. W kroku 5 dojdzie wskazanie konta po adresie e-mail.
//
// Uruchomienie: npm run admin:grant -- "Nick"

import postgres from "postgres";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Brak pliku .env.local. Opis w .env.example.");
  process.exit(1);
}

const nickname = process.argv.slice(2).join(" ").trim();
if (!nickname) {
  console.error('Podaj nick profilu, np. npm run admin:grant -- "Test Admin"');
  process.exit(1);
}

const url = process.env.DIRECT_URL;
if (!url) {
  console.error("Brak DIRECT_URL w .env.local.");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });

try {
  const message = await sql.begin(async (tx) => {
    const [profile] = await tx`
      select id, nickname from profiles where lower(nickname) = lower(${nickname})
    `;
    if (!profile) return `Nie ma profilu o nicku „${nickname}”.`;

    const [existing] = await tx`
      select id from role_grants
      where profile_id = ${profile.id} and role = 'main_admin' and revoked_at is null
    `;
    if (existing) return `„${profile.nickname}” już jest adminem głównym. Nic nie zmieniono.`;

    const [grant] = await tx`
      insert into role_grants (profile_id, role) values (${profile.id}, 'main_admin')
      returning id
    `;
    await tx`
      insert into audit_log (actor_id, action, target_type, target_id, after)
      values (null, 'role.grant', 'role_grant', ${grant.id},
        ${tx.json({ profileId: profile.id, nickname: profile.nickname, role: "main_admin", via: "admin:grant" })})
    `;
    return `Gotowe: „${profile.nickname}” jest adminem głównym. Wpis w logu zmian.`;
  });
  console.log(message);
} catch (error) {
  console.error(`Nie udało się nadać roli: ${error.message}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
