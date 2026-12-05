import { relay } from "../../../../_lib/relay";

// POST /api/formation/propositions/<id>/rejeter -> backend POST /formation/propositions/<id>/rejeter
export async function POST(request: Request, ctx: RouteContext<"/api/formation/propositions/[id]/rejeter">) {
  const { id } = await ctx.params;
  return relay(request, {
    backendPath: `/formation/propositions/${encodeURIComponent(id)}/rejeter`,
    mock: "propositionRejeter",
  });
}
