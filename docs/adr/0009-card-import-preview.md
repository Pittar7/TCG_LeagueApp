# 0009. Import kart z podglądem, bez usuwania (z regułami admina)

- Status: przyjęta
- Data: 2026-12-29

## Problem

Karty pochodzą ze źródła, na które nie mamy wpływu (API wydawcy). Dane mogą się zmienić, karta może zniknąć ze źródła, a format może się zmienić bez zapowiedzi. Jednocześnie karty są w kolekcjach graczy, więc pomyłka w imporcie psuje dane wielu osób.

## Decyzja

- Import ma dwa kroki: **podgląd** i **zapis**. Podgląd porównuje bazę ze źródłem i zapisuje listę zmian w `card_imports`. Zapis wprowadza dokładnie te zmiany w jednej transakcji i dodaje wpis do `audit_log`.
- Podgląd zapamiętuje odcisk stanu bazy. Jeśli przy zapisie stan jest inny, zapis jest odrzucany i trzeba zrobić nowy podgląd.
- **Nic nie jest usuwane.** Dodatek, karta albo wydanie, których źródło już nie podaje, dostaje status `missing`. Gdy wróci do źródła, wraca do statusu `active`.
- Kartę rozpoznajemy po nazwie w obrębie gry, wydanie po kluczu ze źródła, dodatek po kodzie. Zmiana nazwy karty wygląda jak brakująca stara karta i nowa karta.
- Błędy struktury danych ze źródła blokują import. Ostrzeżenia (np. nowa frakcja) nie blokują, ale są widoczne w podglądzie.
- Logika importu jest wspólna dla gier (`src/server/card-import/`). Moduł gry dostarcza tylko katalog w formacie wspólnym (`fetchCatalog`).

## Powód

Admin widzi, co się zmieni, zanim się zmieni. Kolekcje graczy nigdy nie wskazują na usuniętą kartę. Historia importów pozwala odtworzyć, skąd wzięła się dana wartość.

## Konsekwencje

- Tabele kart mają kolumnę `status` i `updated_at`.
- Lista zmian każdego importu jest przechowywana w bazie (pierwszy import EoA to kilkaset kilobajtów).
- Łączenie karty po zmianie nazwy z jej starą wersją wymaga osobnej, ręcznej funkcji (później).
- Poprawki admina do kart (#7) są przechowywane osobno, żeby import ich nie nadpisywał (patrz niżej).

## Uzupełnienie: reguły admina i usuwanie (2026-12-29, #7)

- Poprawki admina są **regułami** w tabeli `card_rules`, nie zmianami w tabeli `cards`. W `cards` zawsze są dane ze źródła, a aplikacja nakłada reguły przy odczycie. Dzięki temu import dalej porównuje bazę ze źródłem, a poprawka przeżywa każdy import.
- Rodzaje reguł: `card_field` (poprawione pole karty, np. koszt), `hide_card` (karta ukryta przed graczami), `skip_set` (dodatek pomijany w imporcie). Reguła ma powód, autora i datę. Odwołanie nie usuwa reguły, tylko ją zamyka (`revoked_at`), więc historia zostaje.
- Pomijany dodatek jest wycinany z katalogu przed porównaniem. Jego karty, które już są w bazie, dostają status `missing`, jak przy zniknięciu ze źródła.
- **Wyjątek od „nic nie jest usuwane”**: admin może usunąć pojedynczą kartę albo wyczyścić całą bazę kart gry. Działa to tylko wtedy, gdy żadna z usuwanych kart nie jest w kolekcji, talii ani boosterze (pilnują tego klucze obce w bazie). Wyczyszczenie wymaga wpisania nazwy gry. Obie operacje trafiają do `audit_log` z zapisem usuniętych danych. Przeznaczenie: zły import albo porządki przed sezonem. Gdy karta jest w użyciu, zostaje ukrycie.
- Do czasu ról (#12) te narzędzia działają tylko w trybie deweloperskim. Docelowo tylko główny admin.
