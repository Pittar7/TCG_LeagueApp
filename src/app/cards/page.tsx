import { redirect } from "next/navigation";

/** Sama zakładka Karty otwiera pierwszą podzakładkę. */
export default function CardsPage() {
  redirect("/cards/collection");
}
