# 0004. Supabase jako baza, konta i zdjęcia

- Status: przyjęta
- Data: 2026-12-28

## Problem

Aplikacja potrzebuje bazy danych, kont użytkowników i miejsca na zdjęcia boosterów. Dane muszą być dostępne z laptopa, komputera stacjonarnego i telefonów graczy.

## Decyzja

Supabase: PostgreSQL, logowanie i przechowywanie plików. Na czas budowy osobny projekt testowy, później osobny produkcyjny.

## Powód

- Trzy potrzebne usługi w jednym miejscu, z darmowym planem na start.
- Zwykły PostgreSQL, bez uzależnienia od własnego formatu danych.

## Konsekwencje

- Darmowy projekt usypia po tygodniu bez ruchu. Budzi się go w panelu.
- Darmowy plan nie robi kopii zapasowych. Własną kopię trzeba przygotować przed startem prawdziwego sezonu.
- Klucze trzymamy wyłącznie w `.env.local`, który nie trafia do repozytorium (repozytorium jest publiczne).
