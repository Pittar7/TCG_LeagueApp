# 0007. Czcionki w repozytorium

- Status: przyjęta
- Data: 2026-12-28

## Problem

Czcionki z Google Fonts wymagają połączenia z serwerami Google, przy budowaniu lub u użytkownika.

## Decyzja

Pliki czcionek (Hanken Grotesk, Chakra Petch) leżą w `src/fonts/` i są ładowane przez `next/font/local`.

## Powód

- Prywatność: przeglądarka gracza nie łączy się z Google.
- Budowanie działa bez dostępu do Google Fonts.
- Pliki są małe, bo zawierają tylko potrzebne znaki (około 70 KB łącznie).

## Konsekwencje

Gdy będą potrzebne inne alfabety, trzeba przygotować nowe pliki czcionek.
