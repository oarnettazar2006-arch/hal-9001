import { connection } from "next/server";
import { demandesCookieHeader } from "../../../_lib/demandes";
import { demoCookieHeader } from "../../../_lib/replay";
import { findScene, safeTarget, scenesEnabled, SCENES } from "../../../_lib/scenes";
import { requestIsHttps, sessionCookieFor } from "../../../_lib/session";

// GET /api/demo/scene/<nom>?vers=/<page> (O16): puts this visitor in a demo scene,
// then redirects (303) to the page asked for (default: the scene's page).
// Sets hal_demo (steps of O12) and hal_session (signed in or out, O15).
// Replay mode, or auto; off with ECHO_MODE=live or HAL_DEMO_SCENES=0.
export async function GET(request: Request, { params }: { params: Promise<{ nom: string }> }) {
  await connection();
  if (!scenesEnabled()) {
    return Response.json(
      { error: { code: "SCENES_INDISPONIBLES", message: "Scènes de démo coupées : ECHO_MODE=live ou HAL_DEMO_SCENES=0." } },
      { status: 404 },
    );
  }
  const { nom } = await params;
  // O29: Next.js has already decoded the name once. A second decoding of « % »
  // (/api/demo/scene/%25) threw URIError, a 500: such a name is just unknown.
  let decoded: string | null;
  try {
    decoded = decodeURIComponent(nom);
  } catch {
    decoded = null;
  }
  const scene = decoded === null ? undefined : findScene(decoded);
  if (!scene) {
    return Response.json(
      {
        error: {
          code: "SCENE_INCONNUE",
          message: `Scène inconnue. Scènes : ${SCENES.map((item) => item.nom).join(", ")}.`,
        },
      },
      { status: 404, headers: { "x-echo-mode": "replay" } },
    );
  }
  const target = safeTarget(new URL(request.url).searchParams.get("vers"), scene.page);
  // Relative Location: the browser stays on the host it asked (localhost, 127.0.0.1,
  // the Vercel address), so the cookies just set go with the next request.
  const headers = new Headers({
    location: target,
    "cache-control": "no-store",
    "x-echo-mode": "replay",
    "x-demo-scene": scene.nom,
  });
  headers.append("set-cookie", demoCookieHeader(new Set(scene.etapes)));
  // O25: a scene starts with no recording request asked by this visitor.
  headers.append("set-cookie", demandesCookieHeader([]));
  headers.append("set-cookie", await sessionCookieFor(scene.compte, requestIsHttps(request)));
  return new Response(null, { status: 303, headers });
}
