import { apiRoute } from "@/server/api";
import { linkCharacter } from "@/server/services/board-service";

// B08 キャラを紐づける（PUT） ／ 外す（DELETE）

type Params = { id: string; characterId: string };

export const PUT = apiRoute<Params>(async ({ userId, params }) => {
  await linkCharacter(userId, params.id, params.characterId, true);
  return new Response(null, { status: 204 });
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await linkCharacter(userId, params.id, params.characterId, false);
  return new Response(null, { status: 204 });
});
