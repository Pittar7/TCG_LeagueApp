// Dostęp do narzędzi admina.
//
// Do czasu przełącznika kont i ról (#12) narzędzia admina działają wyłącznie
// w trybie deweloperskim (npm run dev). W wersji produkcyjnej serwer je odrzuca,
// więc nikt z zewnątrz nie uruchomi importu. W #12 to sprawdzenie zastąpi rola admina.

export class AdminAccessError extends Error {
  constructor() {
    super("Narzędzia admina są na razie dostępne tylko w trybie deweloperskim.");
  }
}

export function adminToolsAllowed(): boolean {
  return process.env.NODE_ENV === "development";
}

export function assertAdminToolsAllowed(): void {
  if (!adminToolsAllowed()) throw new AdminAccessError();
}
