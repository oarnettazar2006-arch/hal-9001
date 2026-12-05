import type { BriefResponse } from "@/lib/api/types";
import { parisTimestamp } from "../../_lib/paris-time";
import { echoMode, errorResponse, mocksEnabled, mockResponse, relay } from "../../_lib/relay";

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
    resolution = { par, note, le: parisTimestamp(new Date()) };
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
