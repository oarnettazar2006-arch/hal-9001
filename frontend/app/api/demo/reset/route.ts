import { connection } from "next/server";
import { echoMode } from "../../_lib/relay";
import { demandesCookieHeader } from "../../_lib/demandes";
import { demoCookieHeader } from "../../_lib/replay";

// POST /api/demo/reset -> { etapes: [] }: clears the hal_demo cookie (O12),
// and the recording requests of this visitor (hal_demandes, O25).
// The replay mode starts the demo again from the beginning for this visitor.
// Nothing changes on the server, in any mode.
export async function POST() {
  await connection();
  const headers = new Headers({ "x-echo-mode": echoMode() === "live" ? "live" : "replay" });
  headers.append("set-cookie", demoCookieHeader(new Set()));
  headers.append("set-cookie", demandesCookieHeader([]));
  return Response.json({ etapes: [] }, { headers });
}
