import { boardUpdateSchema } from "@/schemas/board";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { deleteBoard, getBoard, updateBoard } from "@/server/services/board-service";

// B03 ボード取得 ／ B04 名前・紐づくキャラの変更 ／ B05 削除

type Params = { id: string };

export const GET = apiRoute<Params>(async ({ userId, params }) =>
  Response.json(await getBoard(userId, params.id)),
);

export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = boardUpdateSchema.parse(await readJson(request));
  return Response.json(await updateBoard(userId, params.id, input));
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteBoard(userId, params.id);
  return new Response(null, { status: 204 });
});
