# 0011. Logowanie przez Supabase Auth, sesja tylko na serwerze

- Status: przyjęta
- Data: 2026-12-31

## Problem

Krok 5 wprowadza prawdziwe konta. Trzeba bezpiecznie przechowywać hasła, pilnować limitów prób logowania i mieć drogę do resetu hasła i logowania Google, a jednocześnie zachować zasadę z ADR 0008 i 0010: dane i uprawnienia tylko przez serwer, jedno miejsce ustala użytkownika.

## Decyzja

- **Supabase Auth, e-mail i hasło** (`@supabase/ssr`, `@supabase/supabase-js`). Hasła, limity prób i tokeny obsługuje Supabase. Własnego przechowywania haseł nie ma.
- **Przeglądarka nie rozmawia z Supabase.** Rejestracja, logowanie i wylogowanie to akcje serwera. Sesja jest w ciasteczkach **HttpOnly, SameSite=Lax, Secure w produkcji**, ustawianych przez serwer. Skrypt na stronie nie odczyta tokenu.
- **Proxy (`src/proxy.ts`, dawniej middleware)** odświeża sesję przy każdym żądaniu strony.
- **Profil aplikacji to osobny wiersz** w `profiles` z `auth_user_id`. Zakładany zaraz po koncie Supabase razem z akceptacją regulaminu (`app_terms_acceptances`, wersja z `src/config/legal.ts`). Konto bez profilu (np. nick zajęty w ostatniej chwili) dostaje w Koncie formularz dokończenia rejestracji.
- **`getCurrentUser()`** sprawdza sesję u Supabase (`getUser()`, a nie samo odczytanie ciasteczka) i zwraca profil. W trybie deweloperskim pasek „Tryb testowy” ma pierwszeństwo; logowanie prawdziwym kontem czyści wybór testowy.
- **Bez potwierdzania e-maila** do czasu własnej usługi wysyłki (12.31). Reset hasła i kod na e-mail przyjdą razem z nią.

## Powód

Odpowiedzialność za hasła i ataki na logowanie zostaje u dostawcy, który się w tym specjalizuje. Sesja tylko na serwerze pasuje do reszty aplikacji i ogranicza skutki ewentualnego XSS.

## Konsekwencje

- Lokalnie bez kluczy Supabase logowanie jest wyłączone, a działa pasek testowy. Logowanie testujemy na testowym projekcie Supabase (albo udawanym serwerze Auth poza repo).
- Przełącznik kont jak w Google (12.51) wymaga kilku sesji naraz: rozwiązanie w osobnym PR.
- Usunięcie konta i zmiana e-maila przechodzą przez Supabase (później).
