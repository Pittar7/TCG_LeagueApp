# 0009. Import kart z podglądem, bez usuwania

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
- Poprawki admina do kart (#7) muszą być przechowywane osobno, żeby import ich nie nadpisywał.
