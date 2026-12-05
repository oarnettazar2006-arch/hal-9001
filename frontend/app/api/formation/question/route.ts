import { relay } from "../../_lib/relay";

// POST /api/formation/question -> backend POST /formation/question
export async function POST(request: Request) {
  return relay(request, { backendPath: "/formation/question", mock: "formationQuestion" });
}
