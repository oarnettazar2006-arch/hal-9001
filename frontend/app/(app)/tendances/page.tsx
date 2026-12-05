import { redirect } from "next/navigation";

/**
 * Les tendances de la semaine sont dans la Relève, en tête du brief.
 * L'adresse reste : les liens de démo (/tendances) ouvrent la Relève.
 */
export default function PageTendances() {
  redirect("/direct");
}
