import { paletteOrderSchema } from "@/schemas/palette";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { reorderPalette } from "@/server/services/palette-service";

// P05 並び順の一括更新

type Params = { id: string };

export const PUT = apiRoute<Params>(async ({ request, userId, params }) => {
  const { ids } = paletteOrderSchema.parse(await readJson(request));
  return Response.json({ items: await reorderPalette(userId, params.id, ids) });
});
