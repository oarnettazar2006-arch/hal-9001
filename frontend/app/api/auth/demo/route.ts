import { connection } from "next/server";
import { demoSignIn, requestIsHttps } from "../../_lib/session";

// POST /api/auth/demo (O27), « Entrer en démo »: no password, no account.
// Sets hal_session to a replay session: every later request of this visitor
// is answered from the recording, in every ECHO_MODE, and never reaches the
// Python server. Computed here, never relayed. The body, if any, is ignored.
// O29: a form sent by another site would replace the visitor's session (a real
// account included) with the demo one. The browser says where the request comes
// from (Sec-Fetch-Site): « cross-site » is refused. The button of the site sends
// « same-origin »; a client without this header (curl) is answered as before.
export async function POST(request: Request) {
  await connection();
  if (request.headers.get("sec-fetch-site")?.trim().toLowerCase() === "cross-site") {
    return Response.json(
      { error: { code: "ORIGINE_REFUSEE", message: "« Entrer en démo » s'ouvre depuis le site d'Écho." } },
      { status: 403, headers: { "cache-control": "no-store", "x-echo-mode": "replay" } },
    );
  }
  return demoSignIn(requestIsHttps(request));
}
