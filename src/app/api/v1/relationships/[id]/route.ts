import { relationshipUpdateSchema } from "@/schemas/relationship";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { deleteRelationship, updateRelationship } from "@/server/services/relationship-service";

// R03 関係の更新 ／ R04 関係の削除

type Params = { id: string };

export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = relationshipUpdateSchema.parse(await readJson(request));
  return Response.json(await updateRelationship(userId, params.id, input));
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteRelationship(userId, params.id);
  return new Response(null, { status: 204 });
});
