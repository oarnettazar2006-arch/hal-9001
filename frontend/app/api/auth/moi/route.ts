import { relay } from "../../_lib/relay";
import { localAuth } from "../../_lib/session";

// GET /api/auth/moi -> backend GET /auth/moi (O15): who is signed in, and the level applied.
export async function GET(request: Request) {
  return relay(request, { backendPath: "/auth/moi", offline: localAuth });
}
