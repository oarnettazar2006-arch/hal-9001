import { connection } from "next/server";
import { echoMode } from "../_lib/relay";
import { demoStepList, readDemoSteps } from "../_lib/replay";
import { currentScene, scenesEnabled, SCENES } from "../_lib/scenes";
import { sessionIdentifiant } from "../_lib/session";

// GET /api/demo -> this visitor's demo state, read from its cookies, never from the backend.
// O12: etapes (["lena", "resolu", "boucle"]). O16: compte (signed-in demo account),
// scene (the scene matching the cookies exactly, else null) and the list of scenes,
// each with its link /api/demo/scene/<nom>.
export async function GET(request: Request) {
  await connection();
  const cookie = request.headers.get("cookie");
  const etapes = demoStepList(readDemoSteps(cookie));
  const actives = scenesEnabled();
  return Response.json(
    {
      etapes,
      compte: sessionIdentifiant(cookie),
      scene: actives ? currentScene(cookie) : null,
      scenes_actives: actives,
      scenes: SCENES.map((scene) => ({
        nom: scene.nom,
        titre: scene.titre,
        etapes: scene.etapes,
        compte: scene.compte,
        page: scene.page,
        lien: `/api/demo/scene/${scene.nom}`,
      })),
    },
    { headers: { "x-echo-mode": echoMode() === "live" ? "live" : "replay", "cache-control": "no-store" } },
  );
}
