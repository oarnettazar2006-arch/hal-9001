import { relay } from "../_lib/relay";

// GET /api/secteurs -> backend GET /secteurs
export async function GET(request: Request) {
  return relay(request, { backendPath: "/secteurs", mock: "secteurs" });
}
