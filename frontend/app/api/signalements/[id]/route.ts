import { relay } from "../../_lib/relay";

// PATCH /api/signalements/<id> -> backend PATCH /signalements/<id> (resolve or reopen)
export async function PATCH(request: Request, ctx: RouteContext<"/api/signalements/[id]">) {
  const { id } = await ctx.params;
  return relay(request, {
    backendPath: `/signalements/${encodeURIComponent(id)}`,
    mock: "signalement",
  });
}
