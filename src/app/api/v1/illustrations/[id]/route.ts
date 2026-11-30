import { illustrationUpdateSchema } from "@/schemas/illustration";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { deleteIllustration, updateIllustration } from "@/server/services/illustration-service";
import { removeFiles } from "@/server/storage";

// I03 種類・キャプション・並び順の更新 ／ I05 削除（API設計書 4.7）

type Params = { id: string };

export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = illustrationUpdateSchema.parse(await readJson(request));
  return Response.json(await updateIllustration(userId, params.id, input));
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  const { filePaths } = await deleteIllustration(userId, params.id);
  await removeFiles(filePaths);
  return new Response(null, { status: 204 });
});
