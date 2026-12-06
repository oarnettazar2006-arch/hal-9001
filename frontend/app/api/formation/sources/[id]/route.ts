import type { SourceFormation } from "@/lib/api/types";
import { echoMode, errorResponse, mocksEnabled, mockResponse, relay } from "../../../_lib/relay";

const STATUTS = ["en_vigueur", "a_revoir", "retiree"];

/** C01: the mock applies the requested transition to the requested source (docs/API.md, « Fausses données »). */
async function mockTransition(id: string, body?: ArrayBuffer): Promise<Response> {
  const update = await new Response(body).json().catch(() => null);
  if (!update || !STATUTS.includes(update.statut)) {
    return errorResponse(400, "REQUETE_INVALIDE", "Statut attendu : en_vigueur, a_revoir ou retiree.");
  }
  const snapshot = await mockResponse("sources");
  if (!snapshot.ok) return snapshot;
  const { sources }: { sources: SourceFormation[] } = await snapshot.json();
  const source = sources.find((entry) => entry.media_id === id);
  if (!source) return errorResponse(404, "SOURCE_INCONNUE", `Source inconnue : ${id}.`);

  const motif = typeof update.motif === "string" && update.motif.trim() ? update.motif.trim() : null;
  const revoirLe = typeof update.revoir_le === "string" && update.revoir_le ? update.revoir_le : source.revoir_le;
  const avertissement = update.statut === "a_revoir" ? `À revoir : ${motif ?? "revue demandée"}` : null;
  return Response.json(
    { source: { ...source, statut: update.statut, motif, revoir_le: revoirLe, avertissement } },
    { headers: snapshot.headers },
  );
}

// PATCH /api/formation/sources/<media_id> -> backend PATCH /formation/sources/<media_id> (O32, level 3)
export async function PATCH(request: Request, ctx: RouteContext<"/api/formation/sources/[id]">) {
  const { id } = await ctx.params;
  const mock = echoMode() === "live" && mocksEnabled();
  const response = await relay(request, {
    backendPath: `/formation/sources/${encodeURIComponent(id)}`,
    mock: "sourcePatch",
    offline: mock ? (outgoing) => mockTransition(id, outgoing.body) : undefined,
  });
  if (mock) response.headers.set("x-echo-mode", "mock");
  return response;
}
