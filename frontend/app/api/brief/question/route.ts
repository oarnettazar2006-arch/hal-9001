import { relay } from "../../_lib/relay";

// POST /api/brief/question -> backend POST /brief/question
export async function POST(request: Request) {
  return relay(request, { backendPath: "/brief/question", mock: "briefQuestion" });
}
