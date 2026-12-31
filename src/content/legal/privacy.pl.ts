// Polityka prywatności: WERSJA ROBOCZA do sprawdzenia przez osobę znającą RODO (specyfikacja 12.7).

const privacy = `
> **Wersja robocza.** Polityka prywatności na czas testów. Przed publicznym startem zostanie sprawdzona przez osobę znającą RODO. Miejsca do uzupełnienia są oznaczone w nawiasach kwadratowych.

## 1. Kto przetwarza dane

1. Administratorem danych konta (nick, e-mail, hasło, ustawienia) jest [imię i nazwisko albo nazwa, adres, e-mail] (dalej: „my”).
2. Administratorem danych związanych z ligą danego sklepu (zgłoszenie, kolekcja, boostery, wyniki) jest ten sklep. My przetwarzamy je w jego imieniu na podstawie umowy powierzenia. [model do potwierdzenia, specyfikacja 12.7]

## 2. Jakie dane zbieramy i po co

- **Nick, e-mail i hasło** (u dostawcy logowania hasło jest przechowywane wyłącznie jako skrót): konto i logowanie. Podstawa: umowa (art. 6 ust. 1 lit. b RODO).
- **ID i nick z oficjalnej aplikacji gry:** dopasowanie wyników, zgłoszenie do ligi. Podstawa: umowa (art. 6 ust. 1 lit. b).
- **Imię i nazwisko (opcjonalnie):** weryfikacja przez organizatora; publicznie tylko za osobną zgodą. Podstawa: zgoda (art. 6 ust. 1 lit. a).
- **Kolekcja, boostery i ich zdjęcia, talie, wyniki:** prowadzenie ligi. Podstawa: umowa (art. 6 ust. 1 lit. b).
- **Historia zmian (kto i kiedy coś zmienił), adres IP w logach:** bezpieczeństwo, wyjaśnianie sporów. Podstawa: prawnie uzasadniony interes (art. 6 ust. 1 lit. f).

## 3. Komu przekazujemy dane

1. Sklepowi, którego ligi dotyczą dane, oraz wyznaczonym przez niego administratorom.
2. Innym graczom ligi: nick, wyniki, a po turniejach talie zgodnie z zasadami widoczności. Zdjęcia boosterów widzą tylko świadkowie i administratorzy ligi.
3. Dostawcom usług: Supabase (baza danych, logowanie, przechowywanie zdjęć) i [dostawca hostingu]. [Region przechowywania danych i ewentualne przekazanie poza EOG do sprawdzenia.]

## 4. Jak długo

1. Dane konta przechowujemy do usunięcia konta.
2. Dane ligi przechowujemy przez czas trwania ligi i [okres do ustalenia] po jej zakończeniu. Zdjęcia boosterów mogą być usuwane po zakończeniu sezonu.

## 5. Twoje prawa

Masz prawo do dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przeniesienia, sprzeciwu oraz cofnięcia zgody w dowolnym momencie (bez wpływu na wcześniejsze przetwarzanie). Masz też prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych. Kontakt w sprawie danych: [adres e-mail].

## 6. Ciasteczka

Aplikacja używa tylko niezbędnych ciasteczek: sesji logowania i ustawień wyglądu. Nie używamy ciasteczek reklamowych ani analitycznych.
`;

export default privacy;
