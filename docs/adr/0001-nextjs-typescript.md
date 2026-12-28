# 0001. Next.js i TypeScript

- Status: przyjęta
- Data: 2026-12-28

## Problem

Potrzebujemy aplikacji webowej działającej na komputerze i telefonie, z częścią serwerową (konta, uprawnienia, baza), którą rozwija jedna osoba z pomocą AI.

## Decyzja

Next.js (App Router) z TypeScriptem. Jeden projekt i jeden język dla ekranów i serwera.

## Powód

- Ekrany i serwer w jednym repozytorium, bez osobnego backendu.
- TypeScript wyłapuje wiele błędów przed uruchomieniem.
- Duża popularność: łatwo o dokumentację i pomoc.

## Konsekwencje

- Next.js szybko się zmienia. Dokumentacja dopasowana do zainstalowanej wersji jest w `node_modules/next/dist/docs/`.
- Projekt korzysta z Cache Components, więc odczyt ciasteczek i nagłówków w layoucie wymaga przemyślenia (patrz 0003).
