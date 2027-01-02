# TCG League App

A web app for running trading card game leagues in local game stores.
Players keep track of their season collection, record opened boosters with a witness,
build decks for tournaments and follow results, while organizers keep everything in one place
instead of spreadsheets and chat threads.

The first supported game is **Echoes of Astra**. The app is built so that other games
and more stores can be added later.

> **Status: early development.** The app is not available to players yet.
> "TCG League App" is a working name.

## What the app is for

A store league usually runs on paper lists, photos in a group chat and a shared spreadsheet.
This app replaces that with one place where:

- each player has a **season collection**: their starter plus every booster they opened,
- every **booster is confirmed** by another player (a witness) or by an admin, with photos,
- players build **decks** from their own collection and submit them for tournaments,
- organizers publish **tournaments, results and the season table**,
- organizers and admins have a **panel** for approvals, corrections and announcements,
- the whole app works on a **phone**, including the admin panel.

## What works now

- App layout with sections for leagues, cards, announcements, account and admin,
  adapted to phones, tablets and computers, with a slide-out menu on smaller screens.
- Light and dark theme, a high-contrast mode and larger text options.
- Polish and English interface texts.
- Card import for admins, in the admin panel and from the terminal: the app gets cards from the
  official Echoes of Astra API and shows new, changed and missing cards before anything is saved. Imports never delete cards, so player collections stay intact.
  Admins can skip whole sets in every import.
  An automatic check warns when the data format changes.
- Card database for everyone: a grid of card images or a table, search by name and card text,
  filters (faction, type, rarity, cost, set, subtype) and sorting kept in the page address. A card
  opens in a window over the list, with all printings, stats and ability text with game symbols.
- Card corrections for admins: fix a wrong field (the import keeps the fix), hide a card from
  players, delete an unused card, or clear the card database after a bad import. Every change
  needs a reason and is logged.
- Roles checked on the server: main admin, organizer and helper admin, per store and game, with
  optional dates. Until real accounts arrive, a test account switcher is available in development only.
- Starter decks: official starters shared by all stores and unofficial ready decks of a store.
  Paste a list from a deck builder or load a file: the app recognises the cards, suggests names
  for typos and checks the card count.
- Seasons: dates, status, allowed sets, allowed starter decks and season rules (Markdown). Rules can be
  changed during a season, with a reason in the change log. Each league has a public page with its
  current season, starter decks to choose from and rules.
- Season entries: players sign up with their official app ID, pick a starter deck and accept the
  store terms; spectators join right away. Organisers approve players, helper admins can approve
  decks, and nobody approves their own entry. An approved deck becomes the player's collection.
- Collection: progress towards unique cards and playsets (also for the player's chosen colours, which
  can change during the season), a card grid with “2/3” counters, owned and missing filters, and
  export to a deck builder list or a spreadsheet.
- Decks: save your decks (main deck and sideboard) by pasting a list or a file from a deck builder,
  and compare any deck with your collection to see which cards you are missing.
- Leagues, stores and roles in the admin panel: organisers create and rename leagues of their
  store and archive old ones; the main admin adds stores (with a colour checked for readability in
  both themes) and grants or revokes organiser and helper admin roles. Every change is logged.
- Players in the admin panel: a list of a store's players, candidates and spectators with level tabs,
  search and a season filter. Organisers can add players who don't use the app (nickname and official
  app ID only) and add them to a season with a starter deck, which creates their collection.
- Boosters: players add an opened booster with photos (shrunk on the phone before upload) and its cards,
  typed by name or tapped in a card grid. Another player of the season or a store admin compares the
  photo with the list and confirms it, which adds the cards to the collection, or sends it back with a
  comment. Photos can't be replaced, and every step is in the booster's history.
- Booster limit: organisers set the season's booster rule (per tournament or every few weeks) and tournament
  dates; players see "bought 3 / 5, you can buy 2 more". Another booster in the same period, several at once
  or a backlog one needs a reason and, after the witness, an admin's approval.
- Boosters entered by admins: the main admin or an organiser types in backlog boosters and boosters of
  players without an account (photo, cards, opening date, note). They go straight to the collection,
  marked "added by an admin", and are listed in the panel for review.
- Booster fixes and extra boosters: a player reports a mistake in a confirmed booster with the corrected
  list (an admin compares it with the photo and approves or rejects it), admins can fix a list directly,
  and players can ask for extra boosters, which the main admin or an organiser approves or grants by hand.
- Accounts: sign-up with a nickname, e-mail and password (Supabase Auth) and acceptance of the app terms,
  sign-in and sign-out. The session lives only in server-set HttpOnly cookies.
- Account settings: nickname and official app IDs per game (changeable once per season),
  appearance saved to the account, password change and sign-out on all devices.
- Account switcher: up to 5 accounts on one device; accounts added together are linked as one
  person and can't approve each other's entries or boosters.
- Profile takeover: a player prepared by the shop signs up with a one-time code from the organizer
  and gets that profile with its full history.
- Installable web app (PWA): add to the home screen, offline screen when there is no connection.
- Weekly encrypted backups of the database, accounts and booster photos (GitHub Actions), checked by
  restoring them into a temporary database. See `docs/backups.md`.
- Activity log for the main admin: every change in the app with filters (date, who, kind, player, text).
- Witness QR code: a sent booster shows a QR code (and a short code) that the witness scans to open it.
  The new-booster form is saved on the phone as you type, so a lost connection loses nothing.
- Echoes of Astra rules built into the app: card colors and types, special stat values,
  ability text symbols, and deck checks for Constructed and Sealed.
- Database structure for games, stores, leagues, player profiles, roles, cards and a change log.

## Planned

In order of work: profiles created by admins,
boosters with photos and witnesses, player accounts, the online version installable on a phone,
then tournaments, standings and the season table. Trading cards between players,
announcements and a deck builder come later.

## Built with

Next.js, React and TypeScript, CSS Modules, next-intl, PostgreSQL on Supabase with Drizzle ORM,
and Vitest. Important technical decisions are recorded in [docs/adr](docs/adr/).

## Deployment

For online testing the app runs on Vercel (region Dublin, next to the Supabase database in
Ireland). Only the `release` branch is deployed to production. Day-to-day work goes to `main`;
a batch of changes reaches the internet through one pull request from `main` to `release`.
Environment variables are set in the hosting dashboard, never in the repository. The app uses
no Vercel-only services, so it can move to another Node.js host (planned: DigitalOcean App
Platform before the official league start).

## Changes

The history of changes is in [CHANGELOG.md](CHANGELOG.md).

## Disclaimer

This is an independent fan project. It is not affiliated with, endorsed by or sponsored by
Parhelion Studio, the publisher of Echoes of Astra. Card names, texts and images belong
to their respective owners. Card data is read from the publisher's public API and card images
are shown from the publisher's own servers.

## License

No license has been chosen yet. Until then, all rights are reserved by the author.

---

# TCG League App (po polsku)

Aplikacja internetowa do prowadzenia lig gier karcianych w sklepach z grami.
Gracze prowadzą swoją kolekcję z sezonu, zapisują otwarte boostery przy świadku,
budują talie na turnieje i śledzą wyniki, a organizatorzy mają wszystko w jednym miejscu
zamiast w arkuszach i wątkach na czacie.

Pierwsza obsługiwana gra to **Echoes of Astra**. Aplikacja jest zbudowana tak,
żeby później można było dodać inne gry i kolejne sklepy.

> **Stan: wczesna faza budowy.** Aplikacja nie jest jeszcze dostępna dla graczy.
> „TCG League App” to nazwa robocza.

## Do czego służy aplikacja

Liga w sklepie zwykle działa na papierowych listach, zdjęciach na czacie grupy i wspólnym arkuszu.
Aplikacja zastępuje to jednym miejscem, w którym:

- każdy gracz ma **kolekcję z sezonu**: starter i wszystkie otwarte przez siebie boostery,
- każdy **booster jest potwierdzany** przez innego gracza (świadka) albo admina, ze zdjęciami,
- gracze budują **talie** z własnej kolekcji i zgłaszają je na turnieje,
- organizatorzy publikują **turnieje, wyniki i tabelę sezonu**,
- organizatorzy i admini mają **panel** do zatwierdzeń, poprawek i ogłoszeń,
- cała aplikacja działa na **telefonie**, łącznie z panelem admina.

## Co już działa

- Układ aplikacji z sekcjami: ligi, karty, ogłoszenia, konto i panel,
  dopasowany do telefonu, tabletu i komputera, z menu wysuwanym na mniejszych ekranach.
- Motyw jasny i ciemny, tryb wysokiego kontrastu i większy tekst.
- Teksty interfejsu po polsku i angielsku.
- Import kart dla adminów, w panelu i z terminala: aplikacja pobiera karty z oficjalnego API
  Echoes of Astra i pokazuje nowe, zmienione i brakujące karty, zanim cokolwiek zostanie zapisane. Import nigdy nie usuwa kart, więc kolekcje graczy pozostają
  nienaruszone. Admin może pomijać całe dodatki w każdym imporcie. Automatyczne sprawdzanie ostrzega o zmianie formatu danych.
- Baza kart dla wszystkich: siatka grafik albo tabela, wyszukiwanie po nazwie i tekście karty,
  filtry (frakcja, typ, rzadkość, koszt, dodatek, podtyp) i sortowanie zapisane w adresie strony.
  Karta otwiera się w okienku nad listą, ze wszystkimi wydaniami, statystykami i tekstem zdolności z symbolami gry.
- Poprawki kart dla adminów: poprawienie błędnego pola (import nie nadpisuje poprawki), ukrycie
  karty przed graczami, usunięcie nieużywanej karty albo wyczyszczenie bazy kart po złym imporcie.
  Każda zmiana wymaga powodu i trafia do logu.
- Role sprawdzane na serwerze: admin główny, organizator i admin pomocniczy, w sklepie i grze,
  opcjonalnie z datami. Do czasu prawdziwych kont jest przełącznik kont testowych, tylko w trybie deweloperskim.
- Talie startowe: oficjalne startery wspólne dla wszystkich sklepów i nieoficjalne gotowe talie sklepu.
  Wklejasz listę z deckbuildera albo wczytujesz plik: aplikacja rozpoznaje karty, podpowiada nazwy
  przy literówkach i sprawdza liczbę kart.
- Sezony: daty, status, dozwolone dodatki, dozwolone talie startowe i zasady sezonu (Markdown). Zasady
  można zmieniać w trakcie sezonu, z powodem w logu zmian. Każda liga ma stronę z bieżącym sezonem,
  taliami startowymi do wyboru i zasadami.
- Zgłoszenia do sezonu: gracz podaje ID z oficjalnej aplikacji, wybiera talię startową i akceptuje
  regulamin sklepu, a widz dołącza od razu. Graczy zatwierdza organizator, talie także admin pomocniczy,
  a nikt nie zatwierdza własnego zgłoszenia. Zatwierdzona talia staje się kolekcją gracza.
- Kolekcja: postęp w unikalnych kartach i pełnych zestawach (także dla wybranych kolorów gracza, które
  można zmienić w trakcie sezonu), siatka kart z licznikiem „2/3”, filtry posiadanych i brakujących
  kart oraz eksport do listy dla deckbuildera albo arkusza.
- Talie: zapisujesz swoje talie (talia główna i sideboard), wklejając listę albo plik z deckbuildera,
  i porównujesz dowolną talię z kolekcją, żeby zobaczyć, których kart brakuje.
- Ligi, sklepy i role w Panelu: organizator zakłada ligi swojego sklepu, zmienia ich nazwy i przenosi
  stare do archiwum, a admin główny dodaje sklepy (z kolorem sprawdzanym pod kątem czytelności w obu
  motywach) oraz nadaje i odbiera role organizatora i admina pomocniczego. Każda zmiana trafia do logu.
- Gracze w Panelu: lista graczy, kandydatów i widzów sklepu z zakładkami poziomów, wyszukiwaniem
  i filtrem sezonu. Organizator dodaje graczy, którzy nie korzystają z aplikacji (tylko nick i ID
  z oficjalnej aplikacji), i zapisuje ich do sezonu z talią startową, co od razu tworzy ich kolekcję.
- Boostery: gracz dodaje otwarty booster ze zdjęciami (zmniejszanymi w telefonie przed wysłaniem) i kartami,
  wpisywanymi po nazwie albo wybieranymi z siatki. Inny gracz sezonu albo admin sklepu porównuje zdjęcie
  z listą i potwierdza booster, co dodaje karty do kolekcji, albo odsyła go z komentarzem. Zdjęć nie da się
  podmienić, a każdy krok jest w historii boostera.
- Limit boosterów: organizator ustawia zasadę sezonu (za turniej albo co kilka tygodni) i terminy turniejów,
  a gracz widzi „Kupione 3 / 5, możesz dokupić 2”. Kolejny booster w tym samym okresie, kilka naraz albo
  zaległy wymaga powodu i, po świadku, zgody admina.
- Boostery wpisane przez admina: admin główny albo organizator wpisuje zaległe boostery i boostery graczy
  bez konta (zdjęcie, karty, data otwarcia, notatka). Trafiają od razu do kolekcji z oznaczeniem
  „dodane przez admina” i są na liście do przejrzenia w Panelu.
- Poprawki boosterów i dodatkowe boostery: gracz zgłasza pomyłkę w potwierdzonym boosterze z poprawioną
  listą (admin porównuje ją ze zdjęciem i zatwierdza albo odrzuca), admin może poprawić listę od razu,
  a gracz może poprosić o dodatkowe boostery, które admin główny albo organizator zatwierdza lub przyznaje sam.
- Konta: rejestracja z nickiem, e-mailem i hasłem (Supabase Auth) oraz akceptacją regulaminu aplikacji,
  logowanie i wylogowanie. Sesja jest tylko w ciasteczkach HttpOnly ustawianych przez serwer.
- Ustawienia konta: nick i ID z oficjalnych aplikacji dla każdej gry (zmiana raz na sezon),
  wygląd zapisany przy koncie, zmiana hasła i wylogowanie ze wszystkich urządzeń.
- Przełącznik kont: do 5 kont na jednym urządzeniu; konta dodane razem są powiązane jako jedna
  osoba i nie zatwierdzają nawzajem swoich zgłoszeń ani boosterów.
- Przejęcie profilu: gracz przygotowany przez sklep zakłada konto z jednorazowym kodem od organizatora
  i dostaje ten profil z całą historią.
- Aplikacja do zainstalowania (PWA): dodanie do ekranu głównego, ekran „Brak internetu” bez połączenia.
- Cotygodniowe szyfrowane kopie bazy, kont i zdjęć boosterów (GitHub Actions), sprawdzane przez
  odtworzenie w tymczasowej bazie. Zobacz `docs/backups.md`.
- Logi dla admina głównego: każda zmiana w aplikacji z filtrami (data, kto, rodzaj, gracz, tekst).
- Kod QR dla świadka: wysłany booster pokazuje kod QR (i krótki kod), który świadek skanuje, żeby go otworzyć.
  Formularz nowego boostera zapisuje się w telefonie na bieżąco, więc utrata zasięgu niczego nie kasuje.
- Zasady Echoes of Astra wbudowane w aplikację: kolory i typy kart, specjalne wartości statystyk,
  symbole w tekstach zdolności oraz sprawdzanie talii w formatach Constructed i Sealed.
- Struktura bazy danych dla gier, sklepów, lig, profili graczy, ról, kart i logu zmian.

## Plany

W kolejności prac: profile zakładane przez admina,
boostery ze zdjęciami i świadkami, konta graczy, wersja w internecie do zainstalowania na telefonie,
a potem turnieje, standingi i tabela sezonu. Wymiany kart między graczami,
ogłoszenia i kreator talii przyjdą później.

## Technologia

Next.js, React i TypeScript, CSS Modules, next-intl, PostgreSQL w Supabase z Drizzle ORM
oraz Vitest. Ważne decyzje techniczne są zapisane w [docs/adr](docs/adr/).

## Wdrożenie

Na czas testów online aplikacja działa na Vercelu (region Dublin, obok bazy Supabase w Irlandii).
Do produkcji trafia wyłącznie gałąź `release`. Bieżąca praca idzie do `main`, a paczka zmian trafia
do internetu jednym pull requestem z `main` do `release`. Zmienne środowiskowe są ustawione w panelu
hostingu, nigdy w repozytorium. Aplikacja nie korzysta z usług dostępnych tylko na Vercelu, więc
można ją przenieść na inny hosting Node.js (plan: DigitalOcean App Platform przed oficjalnym startem ligi).

## Zmiany

Historia zmian jest w [CHANGELOG.md](CHANGELOG.md).

## Zastrzeżenie

To niezależny projekt fanowski. Nie jest powiązany z Parhelion Studio, wydawcą Echoes of Astra,
ani przez nie wspierany czy sponsorowany. Nazwy, teksty i grafiki kart należą do ich właścicieli.
Dane kart są odczytywane z publicznego API wydawcy, a grafiki kart są wyświetlane
z serwerów wydawcy.

## Licencja

Licencja nie została jeszcze wybrana. Do tego czasu wszelkie prawa zastrzeżone przez autora.
