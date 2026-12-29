# TCG League App

Aplikacja do prowadzenia lig gier karcianych w sklepach: kolekcje graczy, boostery potwierdzane przez świadka, talie, wyniki turniejów i tabela sezonu. Pierwsza obsługiwana gra: Echoes of Astra.

Robocza nazwa repozytorium. Docelowa marka zostanie wybrana później.

## Uruchomienie

Wymagany Node.js w wersji co najmniej 20.9.

```bash
npm install
npm run dev
```

Aplikacja działa pod adresem http://localhost:3000.

## Polecenia

| Polecenie           | Co robi                                                        |
| ------------------- | -------------------------------------------------------------- |
| `npm run dev`       | tryb deweloperski z podglądem zmian                            |
| `npm run build`     | wersja produkcyjna                                             |
| `npm start`         | uruchamia zbudowaną wersję                                     |
| `npm run check`     | TypeScript, ESLint i formatowanie, przed każdym pull requestem |
| `npm run format`    | formatuje wszystkie pliki Prettierem                           |
| `npm run eoa:check` | sprawdza oficjalne API Echoes of Astra i wypisuje raport       |

## Struktura

```
messages/            teksty interfejsu: pl.json, en.json
src/
  app/               strony i układ (Next.js App Router)
  components/        komponenty, każdy w folderze z własnym .module.css
  fonts/             pliki czcionek z licencjami
  i18n/              konfiguracja języków (next-intl)
  styles/
    tokens.css       kolory, czcionki, odstępy, motywy: jedyne źródło wartości
    base.css         wygląd całej strony
docs/adr/            zapis ważnych decyzji
```

Kolejne foldery (`server/`, `games/`, `lib/`) dojdą razem z bazą danych i modułem gry.

## Zasady

- **Style tylko w plikach CSS.** Komponent ma obok siebie plik `.module.css`. Atrybut `style` w JSX jest zablokowany przez ESLint.
- **Wartości tylko z `tokens.css`.** Kolory, odstępy i zaokrąglenia jako zmienne, np. `var(--color-primary)`.
- **Najpierw telefon w CSS.** Styl podstawowy jest pod wąski ekran, a `@media (min-width: 40rem)` i `(min-width: 64rem)` rozszerzają go dla większych.
- **Teksty tylko w `messages/`.** Każdy tekst w obu językach.
- **Kod po angielsku, komentarze po polsku.**

## Sposób pracy

1. Zadanie w GitHub Projects.
2. Osobny branch, np. `feature/booster-photos`.
3. Commity w formacie Conventional Commits: `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`, `chore:`.
4. Pull request z wypełnioną listą kontrolną, scalany przez „Squash and merge”.
5. Dokumentacja aktualizowana w tym samym pull requeście.

## Dokumentacja

- [Decyzje (ADR)](docs/adr/)
- [Historia zmian](CHANGELOG.md)
