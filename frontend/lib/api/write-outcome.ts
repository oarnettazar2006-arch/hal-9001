/** A dropped response can arrive after a field report or decision was saved. */
export function changesFieldData(method: string | undefined, path: string): boolean {
  if (method === "PATCH") return path.startsWith("/signalements/");
  return method === "POST" && (path === "/signalements" || path.startsWith("/formation/propositions/"));
}

export const UNKNOWN_WRITE = {
  code: "ECRITURE_A_VERIFIER",
  message: "Confirmation perdue. Consulte le fil des signalements ou la liste des propositions avant de renvoyer ta modification.",
};
