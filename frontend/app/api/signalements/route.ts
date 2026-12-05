import { relay } from "../_lib/relay";

// POST /api/signalements -> backend POST /signalements (201 with the saved card)
export async function POST(request: Request) {
  return relay(request, { backendPath: "/signalements", mock: "signalements", mockStatus: 201 });
}
