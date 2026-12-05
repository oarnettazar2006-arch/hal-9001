import { connection } from "next/server";
import { echoMode } from "../_lib/relay";
import { demoStepList, readDemoSteps } from "../_lib/replay";

// GET /api/demo -> { etapes: ["lena", "resolu"] }: demo steps done by this visitor (O12).
// Read from the hal_demo cookie, never from the backend. Used by the replay mode only.
export async function GET(request: Request) {
  await connection();
  const etapes = demoStepList(readDemoSteps(request.headers.get("cookie")));
  return Response.json(
    { etapes },
    { headers: { "x-echo-mode": echoMode() === "live" ? "live" : "replay" } },
  );
}
