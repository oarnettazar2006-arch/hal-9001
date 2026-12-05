import { relay } from "../../_lib/relay";

// GET /api/formation/demandes -> backend GET /formation/demandes (O25)
export async function GET(request: Request) {
  return relay(request, { backendPath: "/formation/demandes", mock: "demandes" });
}

// POST /api/formation/demandes -> backend POST /formation/demandes (O25): 201 created, 200 already asked
export async function POST(request: Request) {
  return relay(request, { backendPath: "/formation/demandes", mock: "demande", mockStatus: 201 });
}
