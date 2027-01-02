// Pobiera wszystkie zdjęcia boosterów z Supabase Storage do folderu (kopia zapasowa, 12.69).
// Użycie: node scripts/backup/download-photos.mjs <folder docelowy>

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";
import { listAll, storageConfig, storageHeaders } from "./storage.mjs";

const target = process.argv[2];
if (!target) {
  console.error("Podaj folder docelowy.");
  process.exit(1);
}

const config = storageConfig();
const files = await listAll(config);
let bytes = 0;
for (const path of files) {
  const full = normalize(join(target, path));
  if (!full.startsWith(normalize(target))) throw new Error(`Nieprawidłowa ścieżka: ${path}`);
  const response = await fetch(
    `${config.url}/storage/v1/object/authenticated/${config.bucket}/${path}`,
    { headers: storageHeaders(config) },
  );
  if (!response.ok) throw new Error(`Pobranie ${path} nie udało się (${response.status}).`);
  const data = Buffer.from(await response.arrayBuffer());
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, data);
  bytes += data.length;
}
console.log(`Zdjęcia: ${files.length} plików, ${(bytes / 1024 / 1024).toFixed(1)} MB.`);
