# Praca nad aplikacją

Instrukcja dla osób, które rozwijają aplikację: uruchomienie, baza danych, polecenia, struktura i zasady pracy.
Opis aplikacji dla użytkowników jest w [README](../README.md).

## Uruchomienie

Wymagany Node.js w wersji co najmniej 22.12 (zalecany 24, tak jak u nas). Wymaga tego Vitest.

```bash
npm install
npm run dev
```

Aplikacja działa pod adresem http://localhost:3000.

## Baza danych: pierwsze uruchomienie

Baza to testowy projekt w Supabase. Klucze i hasła trzymamy wyłącznie w `.env.local`, który nigdy nie trafia do repozytorium.

1. Skopiuj `.env.example` jako `.env.local`.
2. W panelu Supabase otwórz projekt i kliknij **Connect** u góry.
3. Skopiuj adres **Transaction pooler** (port 6543) do `DATABASE_URL`, a adres **Session pooler** (port 5432) do `DIRECT_URL`.
4. W obu adresach podmień fragment w nawiasach, np. `[YOUR-DATABASE-PASSWORD]`, na hasło do bazy. Hasło ze znakami `@ # / ? % :` psuje adres, więc najlepiej ustawić hasło z samych liter i cyfr.
5. Sprawdź połączenie: `npm run db:check`.
6. Załóż tabele: `npm run db:migrate`.
7. Wpisz dane testowe (gra, sklep testowy, liga): `npm run db:seed`.

Na drugim komputerze powtarzasz te kroki. Plik `.env.local` przenosisz ręcznie albo wypełniasz od nowa, nigdy przez repozytorium.

### Zmiana w bazie

1. Zmień lub dodaj tabelę w `src/db/schema/`.
2. `npm run db:generate -- --name krotki-opis` tworzy plik migracji w `drizzle/`. Przejrzyj wygenerowany SQL.
3. `npm run db:migrate` wprowadza zmianę do bazy.
4. Plik migracji commitujesz razem ze zmianą schematu. Migracji, które są już w `main`, nie edytujemy.

Każda tabela ma `.enableRLS()`. `npm run db:check` ostrzega, gdy jakaś tabela nie ma RLS.

Darmowy projekt Supabase usypia po tygodniu bez ruchu. Budzi się go w panelu przyciskiem **Restore**.

## Polecenia

| Polecenie             | Co robi                                                               |
| --------------------- | --------------------------------------------------------------------- |
| `npm run dev`         | tryb deweloperski z podglądem zmian                                   |
| `npm run build`       | wersja produkcyjna                                                    |
| `npm start`           | uruchamia zbudowaną wersję                                            |
| `npm run check`       | TypeScript, ESLint, formatowanie i testy, przed każdym pull requestem |
| `npm run format`      | formatuje wszystkie pliki Prettierem                                  |
| `npm run eoa:check`   | sprawdza oficjalne API Echoes of Astra i wypisuje raport              |
| `npm run db:check`    | sprawdza połączenie z bazą z `.env.local`                             |
| `npm run db:generate` | tworzy migrację SQL ze zmian w `src/db/schema/`                       |
| `npm run db:migrate`  | wprowadza migracje do bazy                                            |
| `npm run db:seed`     | wpisuje dane testowe: gra EoA, sklep testowy, liga                    |
| `npm run db:studio`   | przeglądarka tabel w bazie                                            |

## Struktura

```
messages/            teksty interfejsu: pl.json, en.json
src/
  app/               strony i układ (Next.js App Router)
  components/        komponenty, każdy w folderze z własnym .module.css
  config/            stałe ustawienia, np. lista sekcji w nawigacji
  db/                połączenie z bazą i schemat tabel (tylko serwer)
  games/             moduły gier: wszystko, co zależy od konkretnej gry
  fonts/             pliki czcionek z licencjami
  i18n/              konfiguracja języków (next-intl)
  lib/               wspólne funkcje, np. zmienne środowiskowe
  styles/
    tokens.css       kolory, czcionki, odstępy, motywy: jedyne źródło wartości
    base.css         wygląd całej strony
drizzle/             migracje SQL bazy danych
scripts/             skrypty uruchamiane z terminala
docs/
  adr/               zapis ważnych decyzji
  development.md     ten plik
```

## Zasady

- **Style tylko w plikach CSS.** Komponent ma obok siebie plik `.module.css`. Atrybut `style` w JSX jest zablokowany przez ESLint.
- **Wartości tylko z `tokens.css`.** Kolory, odstępy i zaokrąglenia jako zmienne, np. `var(--color-primary)`.
- **Najpierw telefon w CSS.** Styl podstawowy jest pod wąski ekran, a `@media (min-width: 40rem)` i `(min-width: 64rem)` rozszerzają go dla większych.
- **Teksty tylko w `messages/`.** Każdy tekst w obu językach.
- **Kod po angielsku, komentarze po polsku.**

## Sposób pracy

1. Zadanie w GitHub Projects.
2. Osobny branch, np. `feat/booster-photos`.
3. Commity w formacie Conventional Commits: `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`.
4. Pull request z wypełnioną listą kontrolną i tytułem w tym samym formacie (np. `feat: add card import`), scalany przez „Squash and merge”. Tytuł pull requesta staje się tytułem commita w `main`.
5. Dokumentacja aktualizowana w tym samym pull requeście.

## Dokumentacja

- [Decyzje (ADR)](adr/)
- [Historia zmian](../CHANGELOG.md)
