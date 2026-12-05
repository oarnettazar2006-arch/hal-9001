import { relay } from "../_lib/relay";

// GET /api/fil?depuis=<heure>&limite=<n> -> backend GET /fil (O10, live feed of the big screen, query string forwarded)
export async function GET(request: Request) {
  return relay(request, { backendPath: "/fil", mock: "fil" });
}
