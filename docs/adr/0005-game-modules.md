# 0005. Rdzeń i moduły gier

- Status: przyjęta
- Data: 2026-12-28

## Problem

Na start obsługujemy Echoes of Astra, ale aplikacja ma później obsługiwać inne gry karciane i wiele sklepów.

## Decyzja

- Rdzeń (konta, sklepy, sezony, kolekcje, boostery, turnieje, wyniki) nie zna zasad konkretnej gry.
- Wszystko, co zależy od gry, trafia do modułu gry w `src/games/<gra>/`: import kart, cechy kart, rozmiar boostera, zasady talii, formaty importu, etykiety, zasady dogrywki.
- Sklep, gra i liga są w bazie od początku.

## Powód

Przeróbka bazy i kodu pod drugą grę lub drugi sklep byłaby dużo droższa niż przygotowanie miejsca na nie od razu.

## Interfejs (uzupełnienie z 29.12.2026)

- `src/games/types.ts` opisuje `GameModule`: nazwa, link do zasad, kolory z powiązaniem do zmiennych CSS, typy kart, rzadkości, wykończenia, warianty, rozmiar boostera i startera, formaty talii i funkcja `validateDeck`.
- `src/games/registry.ts` zwraca moduł po slugu z tabeli `games` (`getGame("eoa")`).
- Moduł gry zawiera też zamianę danych ze źródła kart (np. API wydawcy) na wspólny model: karta (pola gry) i wydanie (dodatek, numer, wykończenie, wariant, grafika).
- Etykiety wartości są w `messages/*.json` pod kluczem `Games.<gra>`, a problemy w talii mają kody tłumaczone pod `Games.deckIssues`.

## Konsekwencje

Na start powstaje tylko moduł EoA. Druga gra pokaże, czego w module brakuje, i wtedy go uzupełnimy.
