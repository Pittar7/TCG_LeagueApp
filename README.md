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
- Card data from the official Echoes of Astra API, with an automatic check that warns
  when the data format changes.
- Echoes of Astra rules built into the app: card colors and types, special stat values,
  ability text symbols, and deck checks for Constructed and Sealed.
- Database structure for games, stores, leagues, player profiles, roles and a change log.

## Planned

In order of work: card database and card import for admins, seasons and collections,
boosters with photos and witnesses, player accounts, the online version installable on a phone,
then tournaments, standings and the season table. Trading cards between players,
announcements and a deck builder come later.

## Built with

Next.js, React and TypeScript, CSS Modules, next-intl, PostgreSQL on Supabase with Drizzle ORM,
and Vitest. Important technical decisions are recorded in [docs/adr](docs/adr/).

## For developers

Setup, database, commands, project structure and working rules are described in
[docs/development.md](docs/development.md) (in Polish). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Disclaimer

This is an independent fan project. It is not affiliated with, endorsed by or sponsored by
Parhelion Studio, the publisher of Echoes of Astra. Card names, texts and images belong
to their respective owners. Card data is read from the publisher's public API and card images
are shown from the publisher's own servers.

## License

No license has been chosen yet. Until then, all rights are reserved by the author.

---

## Po polsku

Aplikacja do prowadzenia lig gier karcianych w sklepach: kolekcja z sezonu, boostery
potwierdzane przez świadka, talie na turnieje, wyniki i tabela sezonu, a dla organizatora panel
do zatwierdzeń i ogłoszeń. Pierwsza obsługiwana gra to Echoes of Astra. Aplikacja jest
we wczesnej fazie budowy i nie jest jeszcze dostępna dla graczy. Instrukcja dla osób rozwijających
aplikację: [docs/development.md](docs/development.md).
