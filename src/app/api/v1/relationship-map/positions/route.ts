import { nodePositionsSchema } from "@/schemas/relationship";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { saveNodePositions } from "@/server/services/relationship-service";

// R05 写真の位置の保存

export const PUT = apiRoute(async ({ request, userId }) => {
  const { positions } = nodePositionsSchema.parse(await readJson(request));
  await saveNodePositions(userId, positions);
  return new Response(null, { status: 204 });
});
