# 0002. CSS Modules i tokeny

- Status: przyjęta
- Data: 2026-12-28

## Problem

Style rozrzucone po kodzie trudno zmieniać: ta sama zmiana wymaga poprawek w wielu miejscach i z czasem wygląd się rozjeżdża. Aplikacja ma działać na telefonie i komputerze oraz w kilku motywach.

## Decyzja

- Każdy komponent ma własny plik `.module.css` w tym samym folderze.
- Wszystkie kolory, odstępy, czcionki i zaokrąglenia są zmiennymi w `src/styles/tokens.css`.
- Motyw jasny i ciemny przez `light-dark()` i `color-scheme`, wysoki kontrast jako osobny zestaw wartości.
- Najpierw telefon w CSS: styl podstawowy pod wąski ekran, większe ekrany przez `@media (min-width: …)`.
- Bez Tailwinda i bez atrybutu `style` w JSX (pilnuje ESLint).

## Powód

- Zmiana koloru to jedna linia w `tokens.css`.
- Nazwy klas nie kolidują między komponentami.
- Usunięcie komponentu usuwa też jego style.

## Konsekwencje

- Zmienne CSS nie działają w `@media`, więc progi `40rem` i `64rem` wpisujemy ręcznie (opisane w `tokens.css`).
- `light-dark()` wymaga przeglądarek z ostatnich lat, zgodnie z założeniem wspierania dwóch ostatnich wersji.
