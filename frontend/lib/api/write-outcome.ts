/** A dropped response can arrive after a field report or decision was saved. */
export function changesFieldData(method: string | undefined, path: string): boolean {
  if (method === "PATCH") return path.startsWith("/signalements/");
  return method === "POST" && (path === "/signalements" || path.startsWith("/formation/propositions/"));
}

export const VERIFY_COOKIE = "hal_verifier_direct";

/** The marker only affects reads of this collection in this browser session. */
export function verificationPath(writePath: string): string {
  return writePath.startsWith("/formation/propositions/") ? "/formation/propositions" : "/fil";
}

export function verificationCookie(collection: string, clear = false): string {
  return `${VERIFY_COOKIE}=${clear ? "" : "1"}; Path=/api${collection}; SameSite=Lax${clear ? "; Max-Age=0" : ""}`;
}

export function unknownWriteError(writePath: string) {
  const url = `/api${verificationPath(writePath)}?verification=direct`;
  return {
    code: "ECRITURE_A_VERIFIER",
    message: `Confirmation perdue. Vérifie l’état en direct sur ${url}. Si le changement reste introuvable, garde-le en attente pour éviter un double envoi.`,
  };
}
