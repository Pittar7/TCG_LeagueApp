// Lista gier obsługiwanych przez aplikację. Nowa gra: moduł w src/games/<gra>/ i wpis tutaj.

import { eoa } from "./eoa";
import type { GameModule } from "./types";

const GAMES: Readonly<Record<string, GameModule>> = {
  [eoa.slug]: eoa,
};

/** Moduł gry po slugu z bazy (games.slug) albo undefined, gdy aplikacja tej gry nie zna. */
export function findGame(slug: string): GameModule | undefined {
  return GAMES[slug];
}

/** Jak findGame, ale nieznana gra to błąd programu. */
export function getGame(slug: string): GameModule {
  const game = findGame(slug);
  if (!game) throw new Error(`Nieznana gra: ${slug}`);
  return game;
}

export function listGames(): GameModule[] {
  return Object.values(GAMES);
}
