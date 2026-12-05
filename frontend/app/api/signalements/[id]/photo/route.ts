import { connection } from "next/server";
import { errorResponse, mocksEnabled, relay } from "../../../_lib/relay";

// GET /api/signalements/<id>/photo -> backend GET /signalements/<id>/photo (O11)
// The image bytes and their content-type (image/jpeg or image/png) pass through.
// This is the path the backend puts in `fiche.photo_url`.
export async function GET(request: Request, ctx: RouteContext<"/api/signalements/[id]/photo">) {
  await connection();
  if (mocksEnabled()) {
    // No image among the mocks: a mock card points `photo_url` to /media/<file> instead.
    return errorResponse(
      404,
      "PHOTO_ABSENTE",
      "Mode fausses données : aucune photo servie par le serveur. Mets photo_url vers /media/<fichier> dans la fausse donnée.",
    );
  }
  const { id } = await ctx.params;
  return relay(request, {
    backendPath: `/signalements/${encodeURIComponent(id)}/photo`,
    mock: "signalements",
  });
}
