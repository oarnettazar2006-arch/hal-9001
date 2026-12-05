import { connection } from "next/server";
import { echoMode } from "../../_lib/relay";
import { demoCookieHeader } from "../../_lib/replay";

// POST /api/demo/reset -> { etapes: [] }: clears the hal_demo cookie (O12).
// The replay mode starts the demo again from the beginning for this visitor.
// Nothing changes on the server, in any mode.
export async function POST() {
  await connection();
  return Response.json(
    { etapes: [] },
    {
      headers: {
        "set-cookie": demoCookieHeader(new Set()),
        "x-echo-mode": echoMode() === "live" ? "live" : "replay",
      },
    },
  );
}
