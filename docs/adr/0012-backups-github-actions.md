# 0012. Kopie zapasowe przez GitHub Actions, szyfrowane hasłem

- Status: przyjęta
- Data: 2027-01-02

## Problem

Darmowy plan Supabase nie robi kopii zapasowych. Przed startem prawdziwej ligi dane (kolekcje,
boostery ze zdjęciami, konta) muszą mieć kopię, z której da się je odtworzyć, najlepiej bez
ręcznej pracy i bez kosztów.

## Decyzja

- Workflow GitHub Actions raz w tygodniu (i na żądanie) robi `pg_dump` danych aplikacji
  (schematy `public` i `drizzle`), osobno dane kont Supabase Auth, i pobiera wszystkie zdjęcia
  z Supabase Storage.
- Po zrzucie kopia jest odtwarzana w tymczasowej bazie PostgreSQL i porównywana z oryginałem
  (liczba wierszy w każdej tabeli). Nieudane sprawdzenie zatrzymuje workflow.
- Całość jest pakowana i szyfrowana symetrycznie (GnuPG, AES-256) hasłem z sekretów repo,
  zanim trafi do artefaktu. Artefakty są przechowywane 90 dni.
- Instrukcja odtworzenia: `docs/backups.md`.

## Powód

Za darmo dla publicznego repo, automatycznie, z kontrolą, czy kopia się odtwarza. Szyfrowanie
chroni dane graczy, bo artefakty publicznego repo nie są prywatne.

## Konsekwencje

- Zgubione hasło do kopii oznacza bezużyteczne kopie: hasło jest też w menedżerze haseł organizatora.
- Kopia jest u innego dostawcy niż baza (GitHub zamiast Supabase), więc przetrwa utratę projektu Supabase.
- Na płatnym planie Supabase ten workflow zostaje jako druga, niezależna kopia.
