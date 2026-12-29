"use server";

// Akcje serwera ekranu importu kart. Każda sprawdza dostęp, zanim cokolwiek zrobi.

import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { AdminAccessError, assertAdminToolsAllowed } from "@/server/admin-access";
import { loadCatalog } from "@/server/card-import/load-catalog";
import {
  CardImportError,
  applyImport,
  cancelImport,
  createImportPreview,
} from "@/server/card-import/service";

const GAME_SLUG = "eoa";
const IMPORT_PATH = "/admin/cards/import";

export type ImportActionState =
  | null
  | { status: "source-errors"; errors: string[]; warnings: string[] }
  | { status: "up-to-date"; warnings: string[] }
  | { status: "failed"; code: CardImportError["code"] | "access-denied" | "unexpected" };

function failure(error: unknown): ImportActionState {
  if (error instanceof AdminAccessError) return { status: "failed", code: "access-denied" };
  if (error instanceof CardImportError) return { status: "failed", code: error.code };
  console.error(error);
  return { status: "failed", code: "unexpected" };
}

/** Pobiera dane ze źródła i tworzy podgląd. Po utworzeniu przechodzi do podglądu. */
export async function previewImportAction(): Promise<ImportActionState> {
  let importId: string | null;
  try {
    assertAdminToolsAllowed();
    const preview = await createImportPreview(getDb(), {
      gameSlug: GAME_SLUG,
      result: await loadCatalog(GAME_SLUG),
    });
    if (preview.errors.length > 0) {
      return { status: "source-errors", errors: preview.errors, warnings: preview.warnings };
    }
    if (!preview.importId) return { status: "up-to-date", warnings: preview.warnings };
    importId = preview.importId;
  } catch (error) {
    return failure(error);
  }
  // redirect przerywa akcję wyjątkiem, więc musi być poza try.
  redirect(`${IMPORT_PATH}?id=${importId}`);
}

function importIdFrom(formData: FormData): string {
  const value = formData.get("importId");
  return typeof value === "string" ? value : "";
}

export async function applyImportAction(
  _state: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  const importId = importIdFrom(formData);
  try {
    assertAdminToolsAllowed();
    await applyImport(getDb(), { importId });
  } catch (error) {
    return failure(error);
  }
  redirect(`${IMPORT_PATH}?id=${importId}`);
}

export async function cancelImportAction(
  _state: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  const importId = importIdFrom(formData);
  try {
    assertAdminToolsAllowed();
    await cancelImport(getDb(), { importId });
  } catch (error) {
    return failure(error);
  }
  redirect(`${IMPORT_PATH}?id=${importId}`);
}
