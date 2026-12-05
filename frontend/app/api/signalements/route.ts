import { relay } from "../_lib/relay";

// POST /api/signalements -> backend POST /signalements (201 with the saved card)
// JSON card, or multipart (fields fiche = the card as JSON, photo = the image, O11):
// the body and its content-type pass through unchanged.
export async function POST(request: Request) {
  return relay(request, { backendPath: "/signalements", mock: "signalements", mockStatus: 201 });
}
