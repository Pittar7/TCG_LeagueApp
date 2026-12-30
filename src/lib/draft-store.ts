// Szkic formularza w pamięci przeglądarki (IndexedDB), żeby utrata zasięgu nic nie kasowała
// (specyfikacja 12.21). Przechowuje też pliki (Blob), np. zmniejszone zdjęcia.
// Działa tylko w przeglądarce; gdy IndexedDB jest niedostępne, funkcje po prostu nic nie robią.

const DB_NAME = "tcg-league";
const STORE = "drafts";

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb();
  if (!db) return undefined;
  return new Promise<T | undefined>((resolve) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(undefined);
    tx.oncomplete = () => db.close();
  });
}

export async function loadDraft<T>(key: string): Promise<T | undefined> {
  return run<T>("readonly", (store) => store.get(key) as IDBRequest<T>);
}

export async function saveDraft<T>(key: string, value: T) {
  await run("readwrite", (store) => store.put(value, key));
}

export async function deleteDraft(key: string) {
  await run("readwrite", (store) => store.delete(key));
}

export const boosterDraftKey = (profileId: string) => `booster:${profileId}`;
