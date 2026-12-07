import { boardCreateSchema } from "@/schemas/board";
import { apiRoute } from "@/server/api";
import { queryOf, readJson } from "@/server/api-response";
import { createBoard, listBoards } from "@/server/services/board-service";

// B01 ボード一覧（?characterId= でキャラに紐づくものだけ） ／ B02 ボード作成

export const GET = apiRoute(async ({ request, userId }) => {
  const { characterId } = queryOf(request);
  return Response.json({ items: await listBoards(userId, characterId || undefined) });
});

export const POST = apiRoute(async ({ request, userId }) => {
  const input = boardCreateSchema.parse(await readJson(request));
  const board = await createBoard(userId, input);
  return Response.json(board, { status: 201, headers: { Location: `/api/v1/boards/${board.id}` } });
});
