import { apiRoute } from "@/server/api";
import { queryOf } from "@/server/api-response";
import { listJourney } from "@/server/services/journey-service";

// J01 絵の軌跡（?order=asc|desc、?characterId=）

export const GET = apiRoute(async ({ request, userId }) => {
  const { order, characterId } = queryOf(request);
  return Response.json({
    items: await listJourney(userId, {
      order: order === "desc" ? "desc" : "asc",
      characterId: characterId || undefined,
    }),
  });
});
