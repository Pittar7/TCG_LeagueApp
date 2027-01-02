# Historia zmian

Format według [Keep a Changelog](https://keepachangelog.com/pl/1.1.0/), wersje według [Semantic Versioning](https://semver.org/lang/pl/).

## [Niewydane]

### Dodane

- Skrypt `npm run eoa:check`: sprawdza oficjalne API Echoes of Astra, zapisuje surowe dane do `tmp/eoa-api/` i wypisuje raport. Kod wyjścia 1 oznacza zmianę formatu API.
- Połączenie z bazą Supabase przez Drizzle ORM, tylko po stronie serwera.
- Polecenia `db:check`, `db:generate`, `db:migrate` i `db:studio`.
- Wzór zmiennych środowiskowych `.env.example` z opisem, skąd wziąć wartości.
- ADR 0008: dane wyłącznie przez serwer.
- Pierwsza migracja bazy: gry, sklepy, ligi, profile, role i log zmian. RLS włączony na każdej tabeli.
- Polecenie `db:seed` z danymi testowymi.
- Układ aplikacji: zakładki Ligi, Karty, Ogłoszenia, Konto i Panel. Na komputerze w górnym pasku, poniżej 64rem w menu wysuwanym z lewej.
- Podzakładki Kart: Kolekcja, Talie, Boostery, Baza kart.
- Strona startowa z powitaniem, miejscem na ogłoszenia i kafelkami szybkiego przejścia.
- Stopka z linkami do regulaminu, polityki prywatności i wszystkich sekcji (działa bez JavaScriptu).
- Link „Przejdź do treści” dla obsługi klawiaturą.
- Na niskim ekranie (telefon poziomo) nagłówek chowa się przy przewijaniu w dół.
- Moduł gry Echoes of Astra (`src/games/eoa/`): frakcje, typy, rzadkości, statystyki z kodami specjalnymi, tekst zdolności ze znacznikami, sprawdzanie i zamiana danych z API, zasady talii Constructed i Sealed.
- Wspólny interfejs gier i rejestr gier (`src/games/`).
- Testy automatyczne Vitest (`npm test`), uruchamiane także w `npm run check`.
- Tabele kart: dodatki, karty, wydania i historia importów (migracja `0001_cards`).
- Import kart z podglądem zmian (nowe, zmienione, wracające, brakujące) i zapisem w jednej transakcji z wpisem w logu zmian. Nic nie jest usuwane (ADR 0009).
- Ekran importu kart w Panelu (`/admin/cards/import`): podgląd zmian z liczbami i rozwijanymi listami „było → będzie”, zapis, anulowanie i historia importów. Na razie działa tylko w trybie deweloperskim.
- Panel z kafelkami narzędzi admina. Wspólny komponent `LinkTiles` (kafelki na stronie startowej i w Panelu) i `BackLink`.
- Opcjonalna zmienna `CARD_IMPORT_FROM_DIR`: import w Panelu z plików zapisanych przez `eoa:check`.
- Baza kart (`/cards/database`): siatka grafik albo tabela (na telefonie karteczki), wyszukiwanie po nazwie i tekście, filtry frakcji, typu, rzadkości, kosztu, dodatku i podtypu, sortowanie (rzadkość według ważności). Filtry, sortowanie i widok są w adresie strony.
- Strona karty (`/cards/database/<nazwa>`): duża grafika z miniaturami wszystkich wydań, statystyki, tekst zdolności z symbolami `{1}` i `{Exhaust}`, tekst fabularny, ilustratorzy, oznaczenie karty, której źródło już nie podaje.
- Karta w okienku nad Bazą kart (przechwytywana ścieżka `@modal`): lista z filtrami zostaje pod spodem, „wstecz” i Escape zamykają okno, odświeżenie pokazuje pełną stronę karty.
- Opis pod każdą podzakładką Kart, w Bazie kart z listą dodatków z bazy.
- Ekran importu: jeden kafelek „Nowy import” z podsumowaniem (unikalne karty, wszystkie wersje kart, dodatki z pełnymi nazwami) i przyciskiem „Importuj do bazy”. Szczegóły w dwóch kolumnach od 64rem, wersje kart pogrupowane pod kartą i opisane czytelnie (dodatek, numer, wykończenie). W oknie podglądu karty lista jej wersji.
- Podgląd karty z grafiką w ekranie importu: kliknięcie nazwy nowej albo zmienionej karty.
- Kolumna `cards.slug` liczona przez bazę z nazwy (migracja `0002_card-slug`).
- Polecenie `cards:import` (podgląd, `--apply` zapis, `--from` dane z plików).
- `db:check` sprawdza RLS na wszystkich tabelach i wykrywa niepodmienione hasło w adresie.
- Poprawki kart przez admina (#7): tabela `card_rules` (migracja `0003_card-rules`) z poprawionymi polami, ukrytymi kartami i pomijanymi dodatkami. Import ich nie nadpisuje, a aplikacja nakłada je przy odczycie.
- Narzędzia admina w okienku i na stronie karty: „Popraw kartę” (każde pole z wartością z API obok, przywracanie danych z API), „Ukryj kartę” / „Pokaż kartę” i „Usuń na stałe” (tylko nieużywana karta). Każda zmiana wymaga powodu i trafia do logu zmian.
- Strona „Poprawki kart” w Panelu (`/admin/cards/rules`): lista obowiązujących reguł z odwoływaniem i „Wyczyść bazę kart” z potwierdzeniem nazwą gry.
- W ekranie importu „Dodatki do importu”: odznaczony dodatek jest pomijany w kolejnych importach. Podgląd pokazuje, co pominięto, i zaznacza zmiany ze źródła w polach, które mają poprawkę admina.
- Na stronie karty sekcja „Expansions” (dodatek, numer, wersja, wykończenia), nazwy pól z gry po angielsku (Supply Cost, Attack, Health, Influence, Affinity, Ability i inne).
- Sprawdzanie uprawnień na serwerze (ADR 0010): role z `role_grants` (sklep, gra, okres od–do, odebrane role), testy logiki ról. Każda akcja admina wymaga uprawnienia i zapisuje w logu zmian, kto ją wykonał.
- Przełącznik kont testowych w pasku „Tryb testowy” nad nagłówkiem, tylko w trybie deweloperskim. Konta testowe z rolami w `npm run db:seed`: Test Admin, Test Organizator, Test Pomocniczy, Test Gracz A i B.
- W Koncie: kim jesteś i jakie masz role.
- Polecenie `admin:grant`: nadaje rolę admina głównego profilowi o podanym nicku, z wpisem w logu zmian.
- Komunikat „Nie masz dostępu” na stronach Panelu dla osób bez uprawnień.
- Talie startowe (migracja `0004_starters`): oficjalne startery wspólne dla gry (admin główny) i gotowe talie sklepu (organizator i admini sklepu). Panel → Talie startowe: lista, edytor, archiwizacja, wpisy w logu zmian.
- Edytor talii startowej: wklejenie listy lub pliku, karty startowe z bazy, wyszukiwarka z − / +, skład z sumą i ostrzeżeniem przy innej liczbie niż 50.
- Rozpoznawanie list kart (`src/lib/card-list/`): formaty astraset.pro (także z numerami wydań), astrabook.net (z sideboardem), JSON z oficjalnego deckbuildera i zwykłe listy. Podpowiedzi przy nierozpoznanych nazwach. Testy na prawdziwych eksportach.
- `db:seed` dodaje przykładowy Unity Starter Deck, gdy karty są już w bazie.
- Sezony (migracja `0005_seasons`): status, daty, format, dozwolone dodatki, zasada dozwolonych talii startowych z wyborem pojedynczych talii, oficjalne zasady talii, zasady w Markdownie. W lidze naraz jeden sezon w zapisach albo w trakcie.
- Panel → Sezony (admin główny i organizator sklepu): lista i formularz z podglądem zasad. Zmiany poza szkicem wymagają powodu i trafiają do logu.
- Zakładka Ligi: lista lig i strona ligi z bieżącym sezonem, taliami startowymi do wyboru (ze składem) i zasadami.
- Paczka `react-markdown` do wyświetlania zasad (bez HTML i obrazków).
- `db:seed` dodaje „Sezon testowy” w zapisach.
- Zgłoszenia do sezonu (migracja `0006_entries`): gracz albo widz, ID i nick z oficjalnej aplikacji (ID unikalne w grze), wybór talii startowej od razu albo po zatwierdzeniu, akceptacja regulaminu sklepu, wycofanie zgłoszenia. Status zgłoszenia na stronie ligi.
- Panel → Zgłoszenia: zatwierdzanie gracza i talii razem albo osobno, odsyłanie wyboru talii i odrzucanie z komentarzem, nowi widzowie z „Widziane”. Gracza zatwierdza admin główny albo organizator, talię także admin pomocniczy. Nikt nie zatwierdza własnego zgłoszenia.
- Kolekcja jako historia wpisów (`collection_grants`): po zatwierdzeniu talii trafia do niej kopia składu.
- Licznik spraw do załatwienia przy zakładce Panel.
- Panel → Sklep: regulamin sklepu w Markdownie, z wersjami i zapisem akceptacji graczy.
- `db:seed` dodaje regulamin testowy sklepu.
- Kolekcja (`/cards/collection`): postęp (unikalne karty, pełne zestawy, moje kolory, szczegóły według dodatków i rzadkości), siatka kart z licznikiem „2/3”, filtry jak w Bazie kart oraz posiadanie (posiadane, pełne, niepełne, brakujące), wybór sezonu, eksport TXT i CSV.
- „Moje kolory” zapisywane w zgłoszeniu (migracja `0007_my-colors`). Gracz zmienia je w każdej chwili, domyślnie to frakcje talii startowej.
- Moduł gry podaje rozmiar pełnego zestawu (`playsetSize`, EoA: 3).
- Talie gracza (migracja `0008_decks`): talia główna i sideboard, dodawanie przez wklejenie listy, plik albo wyszukiwarkę, kopia i usunięcie.
- „Porównaj z talią” w Kolekcji: karty talii z licznikiem „mam / w talii” i listą braków, sideboard liczony razem z talią główną.
- Panel → Ligi (`/admin/leagues`): nowa liga (sklep, gra, nazwa, adres z nazwy), zmiana nazwy, archiwum i przywracanie, usuwanie ligi bez sezonów. Organizator tylko w swoim sklepie.
- Panel → Sklepy (`/admin/shops`, tylko admin główny): nowy sklep, nazwa i kolor z podglądem i sprawdzaniem kontrastu w jasnym i ciemnym motywie.
- Panel → Role (`/admin/roles`, tylko admin główny): nadawanie roli organizatora i admina pomocniczego po nicku (sklep, opcjonalnie gra i daty), odbieranie i lista aktualnych ról. Admin główny tylko skryptem.
- Uprawnienia `leagues.manage`, `shops.create`, `roles.manage`.
- Wspólny formularz Panelu `AdminForm` i pole koloru `ColorField`.
- Migracja `0009_league-archive`: archiwum lig oraz sprawdzanie adresu i długości nazwy ligi w bazie.
- Panel → Gracze (`/admin/players`, admin główny i organizator w swoim sklepie): lista graczy sklepu z zakładkami (wszyscy, gracze, kandydaci, widzowie, bez konta) i liczbami, wyszukiwanie po nicku i ID, filtr sezonu, poziom opisany słowem i obramowaniem.
- Gracz bez konta: nick i ID z oficjalnej aplikacji, widoczny i edytowany tylko przez sklep, który go założył.
- „Dodaj do sezonu” dla gracza bez konta: sezon w zapisach albo trwający, obowiązkowa talia startowa, od razu zatwierdzony gracz i kolekcja. Zgłoszenie ma znacznik „dodany przez admina”, widoczny też w Panelu → Zgłoszenia.
- Uprawnienie `players.manage`.
- Migracja `0010_players-without-account`: `profiles.managed_by_shop_id` i `season_entries.added_by`.
- Boostery (`/cards/boosters`): dodawanie otwartego boostera (dodatek z dozwolonych w sezonie, liczba boosterów, do 6 zdjęć, karty z wyszukiwarki, w której Enter dodaje kartę, albo z siatki), licznik kart z ostrzeżeniem (EoA: 12 kart na booster), poprawka i wycofanie przed potwierdzeniem.
- Świadek: inny zatwierdzony gracz sezonu albo admin sklepu (`boosters.witness`) potwierdza booster (karty trafiają do kolekcji w tej samej transakcji) albo odsyła go z komentarzem. Nikt nie poświadcza własnego boostera. Listy „Do poświadczenia” i „Moje boostery”, historia boostera z logu zmian.
- Zdjęcia: zmniejszane w przeglądarce do 1600 px (WebP, w Safari JPEG), sprawdzane na serwerze po bajtach, zapisywane bez nadpisywania. Magazyn: folder `tmp/uploads` albo prywatny bucket Supabase Storage (zmienne `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PHOTO_BUCKET`). Zdjęcie widzi tylko właściciel, gracze sezonu i admini sklepu; powiększenie na cały ekran.
- Migracja `0011_boosters`: `booster_openings`, `booster_cards`, `booster_photos`.
- Limit akcji serwera podniesiony do 10 MB (zdjęcia).
- Panel → Turnieje (`/admin/tournaments`, admin główny i organizator, `tournaments.manage`): terminy turniejów sezonu (data, godzina, nazwa, „Przysługuje nowy booster”), zmiana i usuwanie. Gdy w sezonie są już boostery dodane od tego dnia, zmiana wymaga zaznaczenia „Rozumiem”.
- Zasady boosterów w sezonie: „za turniej” albo „co X tygodni”, liczba boosterów na okres.
- Okresy boosterowe i licznik wyliczane z turniejów (bez osobnego licznika w bazie): „Kupione 3 / 5 · możesz dokupić 2” w Kartach → Boostery i w formularzu boostera, z bieżącym i następnym okresem.
- Booster ponad limit (kolejny w okresie, kilka naraz, zaległy): powód (Zaległe / Dodatkowe / Inne) z notatką, po świadku zgoda admina (`boosters.approve`: admin główny, organizator, pomocniczy). Admin w roli świadka zamyka oba kroki. Admin widzi licznik gracza i jego inne boostery z okresu. Liczone przy wysyłce z blokadą na gracza.
- Boostery do zatwierdzenia w Panelu → Zgłoszenia, w Kartach → Boostery i w liczniku przy zakładce Panel.
- Migracja `0012_booster-limits`: tabela `tournaments`, zasady boosterów w `seasons`, powód i decyzja admina w `booster_openings`, status „czeka na admina”.
- Boostery wpisane przez admina (`boosters.enter`: admin główny, organizator): w Panelu → Gracze przy sezonie gracza „Dodaj booster”, ten sam formularz co u gracza z datą otwarcia (od startu sezonu do dziś) i obowiązkową notatką, zdjęcie obowiązkowe. Booster od razu potwierdzony i w kolekcji, bez świadka, ze znaczkiem „dodane przez admina”. Nikt nie wpisuje boostera sobie.
- Panel → Boostery wpisane przez admina (`/admin/boosters`): lista do przejrzenia z filtrem gracza i sezonu.
- Data otwarcia boostera (`opened_on`): według niej booster należy do okresu (u gracza dzień wysłania). Data otwarcia widoczna na stronie boostera.
- Migracja `0013_booster-opened-on`: `opened_on` i `admin_note` w `booster_openings` (istniejące wpisy dostają dzień dodania).
- „Zgłoś pomyłkę” w potwierdzonym boosterze: poprawiona lista (wyszukiwarka, siatka, − / +) i opis; jedno otwarte zgłoszenie na booster, z możliwością wycofania. Admin (`boosters.approve`) widzi zmiany („+1 / −1”) obok zdjęć i zatwierdza albo odrzuca z komentarzem. Kolekcja zmienia się o różnicę (źródło „korekta”), stara lista zostaje w historii.
- Poprawka listy przez admina bez zgłoszenia (`boosters.enter`), od razu, z powodem widocznym dla gracza.
- Prośby o dodatkowe boostery (liczba i powód) w Kartach → Boostery; decyzja admina głównego albo organizatora (`boosters.grant`) w Panelu → Zgłoszenia, z możliwością zmiany liczby.
- Przyznawanie i cofanie dodatkowych boosterów w Panelu → Gracze; dodatkowe boostery widoczne w rozbiciu licznika gracza.
- Zatwierdzenie boostera ponad to, co pokazuje licznik, sama dopisuje różnicę jako dodatkowe („zgoda admina ponad limit”).
- Strona boostera: data otwarcia w nagłówku.
- Migracja `0014_booster-corrections-grants`: `booster_corrections`, `booster_correction_cards`, `booster_requests`, `booster_grants`.
- Kod QR dla świadka: po wysłaniu boostera strona pokazuje kod QR prowadzący do boostera i krótki kod (6 znaków); „Kod QR dla świadka” dostępny, dopóki booster czeka na świadka. W Boostery → Do poświadczenia pole „Znajdź po krótkim kodzie”. Biblioteka `qrcode-generator` (MIT).
- Szkic nowego boostera w telefonie (IndexedDB): sezon, dodatek, liczba, karty, powód i zmniejszone zdjęcia zapisują się na bieżąco, po powrocie do formularza wracają z paskiem „Przywróciłam niewysłany booster” i przyciskiem „Zacznij od nowa”. Bez zasięgu formularz nie wysyła i pokazuje „Brak połączenia”; szkic znika dopiero po zapisie na serwerze.
- Konta (Supabase Auth, e-mail i hasło): `/register` (nick, e-mail, hasło 8–72 znaki, akceptacja regulaminu i polityki prywatności), `/login` z powrotem na stronę, z której się przyszło, wylogowanie w Koncie. Sesja w ciasteczkach HttpOnly, SameSite=Lax, Secure w produkcji; proxy (`src/proxy.ts`) odświeża sesję. Konto bez profilu dostaje w Koncie formularz dokończenia rejestracji. Paczki `@supabase/ssr` 0.12.7 i `@supabase/supabase-js` 2.121.0.
- Akceptacja regulaminu aplikacji zapisana z wersją (`app_terms_acceptances`, wersja w `src/config/legal.ts`).
- Regulamin i polityka prywatności (`/terms`, `/privacy`): wersja robocza PL i streszczenie EN, do sprawdzenia przed publicznym startem.
- Nowa zmienna `SUPABASE_PUBLISHABLE_KEY` (`.env.example`). ADR 0011.
- `SUPABASE_URL` wpisany z dopiskiem `/rest/v1` (tak pokazuje go panel Supabase) albo z ukośnikiem na końcu działa tak samo jak sam adres projektu. Nieznany błąd logowania zapisuje kod w terminalu serwera, a adres odrzucony przez Supabase i wyłączone logowanie e-mailem mają własne komunikaty.
- Migracja `0015_app-terms`.
- Konto w czterech podzakładkach: Profil, Moje gry, Wygląd, Bezpieczeństwo.
- Profil: zmiana nicku raz na sezon (gdy gracz jest w trwającym sezonie albo w sezonie z otwartymi zapisami). Zmiana wymuszona przez admina nie zużywa limitu, a do czasu zmiany gracz widzi pasek pod nagłówkiem.
- Moje gry: ID i nick z oficjalnej aplikacji dla każdej gry. Pierwsze wpisanie bez limitu, potem raz na sezon tej gry. Ten sam limit działa w formularzu zgłoszenia do sezonu.
- Wygląd: motyw, wysoki kontrast, rozmiar tekstu (100, 125, 150%) i przełącznik teł. Zalogowany ma ustawienia zapisane przy koncie, także zmiany z przełączników w nagłówku; na nowym urządzeniu wczytują się same.
- Bezpieczeństwo: zmiana hasła (z obecnym hasłem) i wylogowanie ze wszystkich urządzeń.
- Panel → Gracze: przy graczach z kontem poprawka ID i nicku z oficjalnej aplikacji oraz „Wymuś zmianę nicku”, z powodem w logu (admin główny i organizator w swoim sklepie).
- Migracja `0016_account-settings`.
- Zmiana hasła pokazuje potwierdzenie „Hasło zmienione” także na prawdziwym Supabase (strona po zmianie odświeża się z nowymi ciasteczkami sesji, więc potwierdzenie przychodzi w adresie).
- Przełącznik kont jak w Google: do 5 kont na jednym urządzeniu, każde z własną sesją w ciasteczkach HttpOnly. Menu konta w nagłówku (na telefonie inicjał, na komputerze inicjał i nick): przełączanie bez hasła, „Dodaj kolejne konto”, „Wyloguj to konto”, „Wyloguj wszystkie konta na tym urządzeniu”. Gość widzi w nagłówku „Zaloguj”.
- Konta powiązane: „Dodaj kolejne konto” (po zaznaczeniu zgody) wiąże konta jednej osoby. Zasada „nie zatwierdzasz sam siebie” obejmuje konta powiązane we wszystkich decyzjach (świadek, admin ponad limit, poprawki, zgłoszenia i talie, dodatkowe boostery, boostery admina, Panel → Gracze), a listy spraw do załatwienia ich nie pokazują. Konto → Profil pokazuje konta powiązane; Panel → Gracze pokazuje je tylko adminowi głównemu, który może je rozłączyć z powodem (nie własne).
- Migracja `0017_account-links`.
- Przejęcie profilu bez konta kodem od organizatora: w Panelu → Gracze admin główny albo organizator sklepu generuje jednorazowy kod (8 znaków, ważny 7 dni, nowy unieważnia poprzedni), widoczny tylko raz, z linkiem i kodem QR. Gracz zakłada konto z kodem (`/register?code=…` albo „Mam kod od organizatora”) i dostaje przygotowany profil z całą historią. W bazie jest tylko skrót kodu; limit 10 nieudanych prób na godzinę z jednego adresu.
- Kod QR jako wspólny komponent (`QrSvg`), używany też przy boosterach.
- Migracja `0018_profile-claim`.
- PWA: manifest (`/manifest.webmanifest`), tymczasowe ikony „Liga TCG” (zwykłe, maskable, iPhone) w `public/icons`, tryb bez paska przeglądarki po dodaniu do ekranu głównego i odstępy od wycięcia ekranu (`safe-area`).
- Service worker (`public/sw.js`, tylko w wersji produkcyjnej): zapisuje w telefonie wyłącznie pliki aplikacji i ekran „Brak internetu” (`public/offline.html`); strony z danymi zawsze z serwera.
- „Aplikacja na ekranie głównym”: kafelek na stronie startowej (z „Nie pokazuj więcej”) i stałe miejsce w Konto → Wygląd. Chrome i Edge: przycisk „Zainstaluj aplikację”; iPhone: instrukcja w trzech krokach.
- Wdrożenie testowe na Vercelu: `vercel.json` (region Dublin, obok bazy w Irlandii), produkcja tylko z gałęzi `release`, opis w README.
- Nagłówki bezpieczeństwa dla całej aplikacji: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`.
- Cotygodniowa kopia zapasowa (GitHub Actions, `.github/workflows/backup.yml`): dane aplikacji, konta logowania i zdjęcia boosterów, szyfrowane hasłem (AES-256), przechowywane 90 dni, ze sprawdzeniem odtworzenia w tymczasowej bazie. Instrukcja odtworzenia w `docs/backups.md`, skrypty w `scripts/backup/`. ADR 0012.
- Kolekcja: filtr „Źródło: wszystkie / ze startera / z boosterów” (poprawki boosterów liczą się do boosterów); postęp kolekcji nadal z całości.
- Rejestracja: pole „Powtórz hasło” (sprawdza przeglądarka i serwer).
- Boostery bez sezonu: karta z przyciskiem „Zgłoś się do ligi”, a przy czekającym zgłoszeniu informacja, że czeka na zatwierdzenie.
- Panel → Logi (tylko admin główny): dziennik zmian od najnowszych, po 50 na stronę; każdy wpis z nazwą zdarzenia, autorem, czego dotyczy, powodem i rozwijanymi szczegółami „było → jest” (identyfikatory zamienione na nicki i nazwy). Filtry w adresie strony: okres, kto, rodzaj zdarzenia, gracz, którego dotyczy wpis, wyszukiwanie w szczegółach. Filtr gracza zapisuje w logu wgląd w jego sprawy. Migracja `0019_audit-actor-index`.

### Zmienione

- `npm audit`: `drizzle-kit` (przez `@esbuild-kit/core-utils`) ciągnął `esbuild` 0.18 z podatnością serwera deweloperskiego (GHSA-67mh-4wv8-2f99). Wpis `overrides` w `package.json` wskazuje mu `esbuild` 0.25.12; migracje działają bez zmian, `npm audit` pokazuje 0 podatności.
- Zarchiwizowane ligi nie pokazują się na liście lig ani przy sezonach. Ich strony i historia zostają.
- Połączenie z bazą tworzone przy pierwszym użyciu (`getDb()`), więc build działa bez `.env.local`.
- Daty w interfejsie zawsze w strefie Europe/Warsaw.
- `npm run typecheck` najpierw generuje typy stron (`next typegen`).
- Nawigacja zależna od adresu (zakładki, menu, podzakładki) jest w `Suspense`, więc strony z parametrem w adresie mogą być prerenderowane.
- README opisuje aplikację dla czytelników z zewnątrz: po angielsku, z pełnym tłumaczeniem na polski poniżej.
- Wymagany Node.js co najmniej 22.12.
- `@types/node` w wersji 24, zgodnej z używanym Node.js (wymagane przez Vitest).
- Strona karty: kliknięcie wydania przewija do dużej grafiki, jeśli jest poza ekranem. Wydania z tą samą grafiką (np. zwykła i foil) są jedną miniaturą.
- `cards:import` pomija dodatki ustawione jako pomijane, tak jak import w Panelu.
- Narzędzia Bazy kart (import, poprawki, ukrywanie, usuwanie) ma tylko admin główny, zamiast wszystkich w trybie deweloperskim.
- Zakładka Panel widoczna tylko dla osób z rolą admina. W stopce i na stronie startowej Panelu nie ma.

### Usunięte

- `docs/development.md` z repozytorium. Instrukcja pracy nad aplikacją jest prowadzona poza repo.

### Naprawione

- Kafelek „Poprawki kart” w Panelu (strona istniała, ale nie prowadził do niej żaden link).
- Formularze admina nie czyszczą wpisanych danych, gdy zapis się nie uda (np. zajęta nazwa).
- Pasek „Zapisz” w edytorze talii startowej przyklejony do dołu ekranu.
- Postęp kolekcji w małych kafelkach obok siebie, wybór kolorów i szczegóły zwinięte.
- Filtry w Kolekcji i Bazie kart w jednym rzędzie: rozwijane listy z wyszukiwaniem i checkboxami (frakcja, typ, rzadkość, podtyp, także kilka podtypów naraz).
- Kolekcja domyślnie pokazuje tylko posiadane karty.

## [0.1.0] - 2026-12-28

### Dodane

- Szkielet aplikacji: Next.js 16, TypeScript, ESLint, Prettier.
- Tokeny stylów z motywem jasnym, ciemnym i wysokim kontrastem oraz obsługą większego tekstu.
- Przełącznik motywu i wysokiego kontrastu w nagłówku. Wybór jest zapamiętywany w przeglądarce.
- Komponent `Button` z wariantami `primary`, `secondary`, `danger` i `ghost`.
- Strona startowa z układem na telefon, tablet i komputer.
- Teksty po polsku i angielsku w `messages/`.
- Pasek z informacją przy wyłączonym JavaScripcie.
- Czcionki Hanken Grotesk i Chakra Petch trzymane w repozytorium.
- README, zapis decyzji (ADR) i szablon pull requesta.
