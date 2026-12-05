import { redirect } from "next/navigation";

/** Accueil : l'app s'ouvre sur l'onglet Journal. */
export default function Accueil() {
  redirect("/journal");
}
