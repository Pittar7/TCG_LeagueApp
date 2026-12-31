// Schemat bazy danych. Każda grupa tabel jest w osobnym pliku.
// Nową tabelę dodajesz w odpowiednim pliku, a potem: npm run db:generate, npm run db:migrate.

export * from "./structure";
export * from "./people";
export * from "./audit";
export * from "./cards";
export * from "./starters";
export * from "./seasons";
export * from "./entries";
export * from "./decks";
export * from "./boosters";
export * from "./tournaments";
export * from "./accounts";
