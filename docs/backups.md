# Kopie zapasowe

Darmowy plan Supabase nie robi kopii, więc co tydzień robi je GitHub Actions
(`.github/workflows/backup.yml`, specyfikacja 12.69, ADR 0012).

## Co jest w kopii

Jeden zaszyfrowany plik `backup-RRRR-MM-DD.tar.gz.gpg`, a w nim:

- `app.dump`: dane aplikacji (schemat `public`) i stan migracji (schemat `drizzle`),
- `auth.dump`: konta logowania Supabase (`auth.users`, `auth.identities`, razem ze skrótami haseł),
- `photos/`: wszystkie zdjęcia boosterów z bucketu `booster-photos`.

Kopia powstaje w poniedziałek ok. 3:00 (zimą) i jest przechowywana 90 dni jako artefakt workflow.
Po każdym zrzucie workflow odtwarza bazę w tymczasowej bazie i porównuje liczbę wierszy w każdej
tabeli. Gdy coś się nie uda, GitHub wysyła maila o nieudanym workflow.

Kopię na żądanie robi się w GitHubie: Actions → Kopia zapasowa → Run workflow.

## Sekrety

Settings → Secrets and variables → Actions → New repository secret:

| Sekret                | Skąd                                                                               |
| --------------------- | ---------------------------------------------------------------------------------- |
| `BACKUP_DATABASE_URL` | Supabase → Connect → Session pooler (port 5432), czyli `DIRECT_URL` z `.env.local` |
| `SUPABASE_URL`        | jak w `.env.local`                                                                 |
| `SUPABASE_SECRET_KEY` | jak w `.env.local`                                                                 |
| `BACKUP_PASSPHRASE`   | nowe, długie hasło tylko do kopii; zapisz je też w menedżerze haseł                |

Bez `BACKUP_PASSPHRASE` kopii nie da się odczytać. Zgubione hasło oznacza bezużyteczne kopie.

## Odtworzenie

Potrzebne na komputerze: `gpg` (jest w Git for Windows, w Git Bash), `tar`, klient PostgreSQL 17
(`pg_restore`; na Windows instalator PostgreSQL, wystarczą „Command Line Tools”) i Node.js.

1. **Pobranie:** GitHub → Actions → Kopia zapasowa → wybrane uruchomienie → Artifacts →
   `backup-…` (plik zip z zaszyfrowaną kopią). Rozpakuj zip do pustego folderu poza repo.
2. **Odszyfrowanie** (poprosi o `BACKUP_PASSPHRASE`):

   ```bash
   gpg --decrypt --output backup.tar.gz backup-RRRR-MM-DD.tar.gz.gpg
   mkdir backup && tar -xzf backup.tar.gz -C backup
   ```

3. **Baza.** Adres docelowy to Session pooler (port 5432) projektu, do którego wgrywasz kopię.

   - **Cofnięcie danych w tym samym projekcie** (nadpisuje obecne dane aplikacji; konta logowania
     zostają bez zmian):

     ```bash
     pg_restore --clean --if-exists --no-owner --no-privileges --dbname="ADRES" backup/app.dump
     ```

   - **Nowy, pusty projekt Supabase** (np. po utracie projektu): najpierw dane aplikacji tak jak
     wyżej, potem konta logowania. Konta wgrywa się tylko do projektu bez żadnych użytkowników:

     ```bash
     pg_restore --clean --if-exists --no-owner --no-privileges --dbname="ADRES" backup/app.dump
     pg_restore --data-only --no-owner --no-privileges --dbname="ADRES" backup/auth.dump
     ```

     W nowym projekcie trzeba też: utworzyć prywatny bucket `booster-photos`, ustawić logowanie
     e-mailem (bez potwierdzania e-maila) i adres strony w Authentication → URL Configuration,
     a w hostingu podmienić zmienne środowiskowe.

4. **Zdjęcia** (z folderu repo; zmienne z `.env.local` docelowego projektu). Pliki, które już są
   w buckecie, zostają nietknięte:

   ```bash
   node --env-file=.env.local scripts/backup/upload-photos.mjs ŚCIEŻKA/backup/photos
   ```

5. **Sprawdzenie:** zaloguj się, zajrzyj do kolekcji i boosterów ze zdjęciami.

Najlepiej raz przećwiczyć odtworzenie na testowym projekcie przed startem prawdziwej ligi.
