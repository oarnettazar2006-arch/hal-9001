import { relay } from "../_lib/relay";

// GET /api/brief?secteur=<id>&depuis=<heure> -> backend GET /brief (query string forwarded)
export async function GET(request: Request) {
  return relay(request, { backendPath: "/brief", mock: "brief" });
}
