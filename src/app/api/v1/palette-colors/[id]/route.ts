import { paletteColorUpdateSchema } from "@/schemas/palette";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { deletePaletteColor, updatePaletteColor } from "@/server/services/palette-service";

// P03 色の更新 ／ P04 色の削除

type Params = { id: string };

export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = paletteColorUpdateSchema.parse(await readJson(request));
  return Response.json(await updatePaletteColor(userId, params.id, input));
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deletePaletteColor(userId, params.id);
  return new Response(null, { status: 204 });
});
