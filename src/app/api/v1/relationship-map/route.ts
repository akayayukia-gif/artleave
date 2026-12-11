import { apiRoute } from "@/server/api";
import { queryOf } from "@/server/api-response";
import { getRelationshipMap } from "@/server/services/relationship-service";

// R01 相関図データ（?tagId= でそのタグのキャラだけ）

export const GET = apiRoute(async ({ request, userId }) => {
  const { tagId } = queryOf(request);
  return Response.json(await getRelationshipMap(userId, { tagId: tagId || undefined }));
});
