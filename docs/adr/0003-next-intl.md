# 0003. next-intl do tłumaczeń

- Status: przyjęta
- Data: 2026-12-28

## Problem

Interfejs ma być po polsku i angielsku od początku, a dodanie tłumaczeń później wymagałoby przejrzenia każdego ekranu.

## Decyzja

Biblioteka next-intl. Teksty w `messages/pl.json` i `messages/en.json`, w kodzie tylko klucze.

## Powód

- Najpopularniejsze rozwiązanie dla Next.js App Router, działa w komponentach serwerowych i klienckich.
- Obsługuje liczbę mnogą, daty i liczby w formacie danego języka.

## Konsekwencje

- Na razie język jest stały (polski), żeby strony mogły być generowane statycznie przy włączonych Cache Components.
- Przełącznik języka dojdzie razem z kontami. Wybór trafi do ustawień gracza.
