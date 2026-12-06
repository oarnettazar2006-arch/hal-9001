/** A dropped response can arrive after a field report or decision was saved. */
export function changesFieldData(method: string | undefined, path: string): boolean {
  // O32: a source's status or an upload is a write too (the referent's sources).
  if (method === "PATCH") return path.startsWith("/signalements/") || path.startsWith("/formation/sources/");
  return method === "POST" && (
    path === "/signalements" || path.startsWith("/formation/propositions/") || path === "/formation/sources"
  );
}

export const VERIFY_COOKIE = "hal_verifier_direct";

/** The marker only affects reads of this collection in this browser session. */
export function verificationPath(writePath: string): string {
  if (writePath.startsWith("/formation/propositions/")) return "/formation/propositions";
  if (writePath.startsWith("/formation/sources")) return "/formation/sources";
  return "/fil";
}

export function verificationCookie(collection: string): string {
  return `${VERIFY_COOKIE}=1; Path=/api${collection}; SameSite=Lax`;
}

export function unknownWriteError(writePath: string) {
  const url = `/api${verificationPath(writePath)}?verification=direct`;
  return {
    code: "ECRITURE_A_VERIFIER",
    message: `Confirmation perdue. Vérifie l’état en direct sur ${url}. Si le changement reste introuvable, garde-le en attente pour éviter un double envoi.`,
  };
}
