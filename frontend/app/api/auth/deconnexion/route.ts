import { relay } from "../../_lib/relay";
import { localAuth } from "../../_lib/session";

// POST /api/auth/deconnexion -> backend POST /auth/deconnexion (O15): clears hal_session.
export async function POST(request: Request) {
  return relay(request, { backendPath: "/auth/deconnexion", offline: localAuth });
}
