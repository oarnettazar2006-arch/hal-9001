import { relay } from "../../../_lib/relay";

// PATCH /api/formation/sources/<media_id> -> backend PATCH /formation/sources/<media_id> (O32, level 3)
export async function PATCH(request: Request, ctx: RouteContext<"/api/formation/sources/[id]">) {
  const { id } = await ctx.params;
  return relay(request, {
    backendPath: `/formation/sources/${encodeURIComponent(id)}`,
    mock: "sourcePatch",
  });
}
