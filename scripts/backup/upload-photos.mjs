// Wgrywa zdjęcia z rozpakowanej kopii do Supabase Storage (odtworzenie, 12.69).
// Pliki, które już są w buckecie, zostają nietknięte (zdjęć się nie nadpisuje).
// Użycie: node scripts/backup/upload-photos.mjs <folder z kopii>

import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative, sep } from "node:path";
import { storageConfig, storageHeaders } from "./storage.mjs";

const source = process.argv[2];
if (!source) {
  console.error("Podaj folder ze zdjęciami z kopii.");
  process.exit(1);
}

const TYPES = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

const config = storageConfig();
let added = 0;
let skipped = 0;
for await (const file of walk(source)) {
  const path = relative(source, file).split(sep).join("/");
  const response = await fetch(`${config.url}/storage/v1/object/${config.bucket}/${path}`, {
    method: "POST",
    headers: {
      ...storageHeaders(config),
      "Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
      "x-upsert": "false",
    },
    body: await readFile(file),
  });
  if (response.ok) {
    added += 1;
    continue;
  }
  // Supabase zgłasza istniejący plik jako 409 albo 400 z opisem „Duplicate”
  const body = await response.text();
  if (response.status === 409 || /duplicate|already exists/i.test(body)) skipped += 1;
  else throw new Error(`Wgranie ${path} nie udało się (${response.status}): ${body.slice(0, 200)}`);
}
console.log(`Zdjęcia: wgrane ${added}, już były ${skipped}.`);
