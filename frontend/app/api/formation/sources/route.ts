import { relay } from "../../_lib/relay";

// O32, level 3 only (referent, admin). The Python server checks the session;
// the replay checks the replay session's level (replay.ts).

// GET /api/formation/sources -> backend GET /formation/sources
export async function GET(request: Request) {
  return relay(request, { backendPath: "/formation/sources", mock: "sources" });
}

// POST /api/formation/sources (multipart: fichier, titre, auteur, date, niveau, revoir_le, remplace)
// -> backend POST /formation/sources. 201 with the new source and the replaced one.
export async function POST(request: Request) {
  return relay(request, { backendPath: "/formation/sources", mock: "sourceDepot", mockStatus: 201 });
}
