// Zdjęcie boostera. Dostęp: właściciel, inni gracze tego sezonu i admini sklepu.
// Przy Supabase przekierowanie na link ważny kilka minut, lokalnie zawartość pliku.

import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { isAllowed } from "@/server/admin-access";
import { getCurrentUser } from "@/server/auth/current-user";
import { canView, getBooster, getPhoto } from "@/server/boosters/service";
import { readPhoto } from "@/server/photos/storage";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/cards/boosters/photo/[id]">,
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const db = getDb();
  const photo = await getPhoto(db, id);
  const booster = photo ? await getBooster(db, photo.openingId) : null;
  if (!photo || !booster) return new NextResponse(null, { status: 404 });
  const isShopAdmin = await isAllowed("boosters.witness", { shopId: booster.shopId });
  if (!(await canView(db, booster, user.profileId, isShopAdmin))) {
    return new NextResponse(null, { status: 404 });
  }
  const result = await readPhoto(photo.path);
  if (result.kind === "redirect") return NextResponse.redirect(result.url, 302);
  return new NextResponse(Buffer.from(result.bytes), {
    headers: {
      "Content-Type": photo.contentType,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
