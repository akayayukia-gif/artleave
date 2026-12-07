import { boardItemCreateSchema } from "@/schemas/board";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { createItem } from "@/server/services/board-service";

// B06 付箋・リンクを貼る

type Params = { id: string };

export const POST = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = boardItemCreateSchema.parse(await readJson(request));
  return Response.json(await createItem(userId, params.id, input), { status: 201 });
});
