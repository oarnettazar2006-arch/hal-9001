import { relay } from "../../_lib/relay";

// GET /api/formation/propositions?statut=<statut> -> backend GET /formation/propositions (query string forwarded)
export async function GET(request: Request) {
  return relay(request, { backendPath: "/formation/propositions", mock: "propositions" });
}
