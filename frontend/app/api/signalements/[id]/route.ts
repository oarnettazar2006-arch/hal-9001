import type { BriefResponse } from "@/lib/api/types";
import { parisTimestamp } from "../../_lib/paris-time";
import { echoMode, errorResponse, mocksEnabled, mockResponse, relay } from "../../_lib/relay";

/**
 * O27, same rule as the server (SignalerService.repair_time): the time said in the
 * repair note when it lies between the report and now, else now. Minutes only.
 */
function repairTime(said: unknown, reported: string): string | null {
  const now = new Date();
  now.setSeconds(0, 0);
  if (said === undefined || said === null || (typeof said === "string" && !said.trim())) return parisTimestamp(now);
  const moment = typeof said === "string" ? new Date(said.trim()) : null;
  // Same answer as the server for a value that is not an ISO 8601 time.
  if (!moment || Number.isNaN(moment.getTime())) return null;
  moment.setSeconds(0, 0);
  if (moment.getTime() > now.getTime() || moment.getTime() < new Date(reported).getTime()) return parisTimestamp(now);
  return parisTimestamp(moment);
}

async function mockStatus(id: string, body?: ArrayBuffer): Promise<Response> {
  const update = await new Response(body).json().catch(() => null);
  if (update?.statut !== "resolu" && update?.statut !== "ouvert") {
    return errorResponse(400, "REQUETE_INVALIDE", "Statut attendu : ouvert ou resolu.");
  }
  const snapshot = await mockResponse("brief");
  if (!snapshot.ok) return snapshot;
  const brief: BriefResponse = await snapshot.json();
  const fiche = [...brief.problemes, ...brief.resolus].find((entry) => entry.fiche.id === id)?.fiche;
  if (!fiche) return errorResponse(404, "SIGNALEMENT_INCONNU", `Signalement inconnu : ${id}.`);

  let resolution = null;
  if (update.statut === "resolu") {
    const par = typeof update.par === "string" ? update.par.trim() : "";
    const note = typeof update.note === "string" ? update.note.trim() : "";
    if (!par || !note) {
      const missing = [!par && "par", !note && "note"].filter(Boolean).join(", ");
      return errorResponse(400, "CHAMP_MANQUANT", `Champs à remplir : ${missing}.`);
    }
    const le = repairTime(update.heure, fiche.heure);
    if (!le) {
      return errorResponse(400, "REQUETE_INVALIDE", "Heure invalide : format ISO 8601 attendu (2026-12-05T09:04:00+01:00).");
    }
    resolution = { par, note, le };
  }
  return Response.json({ fiche: { ...fiche, statut: update.statut, resolution } }, { headers: snapshot.headers });
}

// PATCH /api/signalements/<id> -> backend PATCH /signalements/<id> (resolve or reopen)
export async function PATCH(request: Request, ctx: RouteContext<"/api/signalements/[id]">) {
  const { id } = await ctx.params;
  const mock = echoMode() === "live" && mocksEnabled();
  const response = await relay(request, {
    backendPath: `/signalements/${encodeURIComponent(id)}`,
    offline: mock ? (outgoing) => mockStatus(id, outgoing.body) : undefined,
  });
  if (mock) response.headers.set("x-echo-mode", "mock");
  return response;
}
