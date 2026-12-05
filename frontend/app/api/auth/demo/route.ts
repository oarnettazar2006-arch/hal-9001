import { connection } from "next/server";
import { demoSignIn, requestIsHttps } from "../../_lib/session";

// POST /api/auth/demo (O27), « Entrer en démo »: no password, no account.
// Sets hal_session to a replay session: every later request of this visitor
// is answered from the recording, in every ECHO_MODE, and never reaches the
// Python server. Computed here, never relayed. The body, if any, is ignored.
export async function POST(request: Request) {
  await connection();
  return demoSignIn(requestIsHttps(request));
}
