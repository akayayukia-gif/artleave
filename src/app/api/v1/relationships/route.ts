import { relationshipCreateSchema } from "@/schemas/relationship";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { createRelationship } from "@/server/services/relationship-service";

// R02 関係の追加

export const POST = apiRoute(async ({ request, userId }) => {
  const input = relationshipCreateSchema.parse(await readJson(request));
  return Response.json(await createRelationship(userId, input), { status: 201 });
});
