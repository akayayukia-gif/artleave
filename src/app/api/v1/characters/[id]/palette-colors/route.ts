import { paletteColorCreateSchema } from "@/schemas/palette";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { addPaletteColor, listPalette } from "@/server/services/palette-service";

// P01 パレット取得 ／ P02 色の追加

type Params = { id: string };

export const GET = apiRoute<Params>(async ({ userId, params }) =>
  Response.json({ items: await listPalette(userId, params.id) }),
);

export const POST = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = paletteColorCreateSchema.parse(await readJson(request));
  return Response.json(await addPaletteColor(userId, params.id, input), { status: 201 });
});
