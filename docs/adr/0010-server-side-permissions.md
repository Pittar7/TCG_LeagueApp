# 0010. Uprawnienia sprawdzane na serwerze, wymienne źródło użytkownika

- Status: przyjęta
- Data: 2026-12-29

## Problem

Narzędzia admina (import i poprawki kart) działały dotąd tylko w trybie deweloperskim. Prawdziwe konta dochodzą dopiero w kroku 5, a do tego czasu trzeba budować i testować funkcje dla różnych ról: admina głównego, organizatora, admina pomocniczego, gracza i gościa.

## Decyzja

- **Jedno miejsce ustala, kim jest użytkownik:** `getCurrentUser()` w `src/server/auth/current-user.ts`. Do kroku 5 czyta profil testowy wybrany przełącznikiem (ciasteczko httpOnly). Działa tylko w trybie deweloperskim i tylko dla profili z `is_test_account`. W buildzie produkcyjnym użytkownik jest zawsze gościem. W kroku 5 zmieni się tylko środek tej funkcji (sesja Supabase).
- **Uprawnienia to czysta, testowana logika:** `can(użytkownik, akcja, dzień, zakres)` w `src/server/auth/permissions.ts`. Liczy role z `role_grants`: rola odebrana nie działa, okres od–do obejmuje oba dni (data w strefie Europe/Warsaw), rola w sklepie i grze działa tylko w nich, admin główny obejmuje wszystko.
- **Każda akcja serwera wymaga uprawnienia** (`requirePermission`) i zapisuje w logu zmian profil, który ją wykonał. Ukrycie przycisku albo zakładki w interfejsie to tylko wygoda, nie zabezpieczenie.
- **Akcje na start:** `admin.panel` (każda aktywna rola admina), `cards.manage` i `cards.delete` (tylko admin główny, bo Baza kart jest wspólna dla wszystkich sklepów). Kolejne dochodzą razem z funkcjami.
- **Pierwszy admin główny** powstaje skryptem `npm run admin:grant`, z wpisem w logu. W aplikacji nie ma przycisku do nadania sobie roli.

## Powód

Funkcje dla ról da się budować i sprawdzać od razu, a logowanie podmienia potem tylko źródło informacji „kim jest użytkownik”. Logika ról jest w jednym miejscu i ma testy, więc pomyłka w uprawnieniach nie rozejdzie się po aplikacji.

## Konsekwencje

- Strony z narzędziami admina mają część zależną od użytkownika w `Suspense`, bo użytkownik jest znany dopiero przy żądaniu.
- Przełącznika kont testowych nie ma w buildzie produkcyjnym. Przed wyjściem do internetu (krok 5) trzeba go usunąć z drogi do produkcji całkowicie, razem z kontami testowymi w bazie produkcyjnej.
- Konto testowe nie jest zabezpieczeniem. Bez prawdziwych kont aplikacja nie trafia do internetu.
