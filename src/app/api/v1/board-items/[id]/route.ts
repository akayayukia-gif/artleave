import { boardItemUpdateSchema } from "@/schemas/board";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { deleteItem, updateItem } from "@/server/services/board-service";

// B09 貼ったものの移動・大きさ・回転・重なり順・中身の変更 ／ B10 削除

type Params = { id: string };

export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = boardItemUpdateSchema.parse(await readJson(request));
  return Response.json(await updateItem(userId, params.id, input));
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteItem(userId, params.id);
  return new Response(null, { status: 204 });
});
