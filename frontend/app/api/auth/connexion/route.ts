import { relay } from "../../_lib/relay";
import { localAuth } from "../../_lib/session";

// POST /api/auth/connexion -> backend POST /auth/connexion (O15).
// Replay mode, or no backend in auto mode: the demo accounts are checked here.
export async function POST(request: Request) {
  return relay(request, { backendPath: "/auth/connexion", offline: localAuth });
}
