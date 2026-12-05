import { redirect } from "next/navigation";

/** Ancienne adresse du bilan : la semaine vit maintenant dans la Relève. */
export default function PageBilan() {
  redirect("/direct?vue=semaine");
}
