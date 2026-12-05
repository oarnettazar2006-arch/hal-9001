import { relay } from "../../_lib/relay";

// POST /api/signalements/transcrire -> backend POST /signalements/transcrire
// Accepts JSON { texte, auteur } or multipart/form-data (fields audio or texte,
// auteur, and an optional photo since O11): the body and its content-type
// (with the multipart boundary) pass through unchanged.
export async function POST(request: Request) {
  return relay(request, { backendPath: "/signalements/transcrire", mock: "transcrire" });
}
