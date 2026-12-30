// Zmniejszanie zdjęcia w przeglądarce przed wysłaniem (specyfikacja 5.4):
// dłuższy bok do 1600 px, format WebP. Safari bez WebP w canvas dostaje JPEG.

import { PHOTO_MAX_SIDE, scaledSize } from "@/server/boosters/rules";

const QUALITY = 0.82;

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function compressPhoto(file: File): Promise<Blob> {
  // imageOrientation: zdjęcie z telefonu obrócone tak, jak było robione
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = scaledSize(bitmap.width, bitmap.height, PHOTO_MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const webp = await toBlob(canvas, "image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await toBlob(canvas, "image/jpeg");
  if (!jpeg) throw new Error("toBlob");
  return jpeg;
}
