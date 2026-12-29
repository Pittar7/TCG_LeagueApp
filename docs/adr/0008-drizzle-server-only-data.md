# 0008. Dane wyłącznie przez serwer, Drizzle ORM

- Status: przyjęta
- Data: 2026-12-29

## Problem

Supabase pozwala czytać bazę bezpośrednio z przeglądarki, z regułami dostępu (RLS) w bazie. Wtedy każda reguła uprawnień musiałaby być napisana w SQL i bezbłędna, bo klucz z przeglądarki widzi każdy. Aplikacja ma złożone uprawnienia: role w sklepie i grze, admini pomocniczy na okres, zakaz zatwierdzania własnych boosterów.

## Decyzja

- Dane czyta i zapisuje **wyłącznie serwer** aplikacji, przez Drizzle ORM i bibliotekę `postgres`.
- Uprawnienia sprawdza serwer, w jednym wspólnym miejscu.
- RLS jest włączony na wszystkich tabelach **bez publicznych reguł**, więc kluczem z przeglądarki nie da się odczytać żadnej tabeli. To druga warstwa ochrony, gdyby ktoś przez pomyłkę użył Supabase w przeglądarce.
- Przeglądarka będzie używać Supabase tylko do logowania (od kroku 5).
- Zmiany schematu to migracje SQL w repo (`drizzle/`), generowane przez `drizzle-kit`.
- Aplikacja łączy się przez Transaction pooler (port 6543), migracje przez Session pooler (port 5432).

## Powód

- Uprawnienia w TypeScripcie łatwiej czytać, testować i zmieniać niż reguły w SQL.
- Typy tabel są w kodzie, więc literówka w nazwie kolumny to błąd kompilacji.
- Migracje w repo pozwalają odtworzyć ten sam schemat na drugim komputerze i w produkcji.

## Konsekwencje

- Pliki `src/db/` i `src/lib/env.ts` mają `import "server-only"`. Gdy trafią do kodu przeglądarki, build się nie uda.
- Pooler w trybie transakcji nie obsługuje nazwanych zapytań przygotowanych, więc klient ma `prepare: false`.
- Bez publicznych reguł RLS funkcje Supabase działające wprost z przeglądarki (np. Realtime) wymagałyby osobnej decyzji.
- Połączenie bezpośrednie Supabase (bez poolera) działa tylko przez IPv6, dlatego do migracji używamy Session poolera.
