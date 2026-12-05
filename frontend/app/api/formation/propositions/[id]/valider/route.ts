import { relay } from "../../../../_lib/relay";

// POST /api/formation/propositions/<id>/valider -> backend POST /formation/propositions/<id>/valider
export async function POST(request: Request, ctx: RouteContext<"/api/formation/propositions/[id]/valider">) {
  const { id } = await ctx.params;
  return relay(request, {
    backendPath: `/formation/propositions/${encodeURIComponent(id)}/valider`,
    mock: "propositionValider",
  });
}
