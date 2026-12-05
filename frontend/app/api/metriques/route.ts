import { relay } from "../_lib/relay";

// GET /api/metriques?secteur=<id>&depuis=<heure>&jusqua=<heure> -> backend GET /metriques (O14, query string forwarded)
export async function GET(request: Request) {
  return relay(request, { backendPath: "/metriques", mock: "metriques" });
}
