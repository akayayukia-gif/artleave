import { termUpdateSchema } from "@/schemas/term";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { deleteTerm, getTerm, updateTerm } from "@/server/services/term-service";

// W03 用語詳細 ／ W04 用語更新 ／ W05 用語削除（API設計書 4.4）

type Params = { id: string };

export const GET = apiRoute<Params>(async ({ userId, params }) =>
  Response.json(await getTerm(userId, params.id)),
);

export const PATCH = apiRoute<Params>(async ({ request, userId, params }) => {
  const input = termUpdateSchema.parse(await readJson(request));
  return Response.json(await updateTerm(userId, params.id, input));
});

export const DELETE = apiRoute<Params>(async ({ userId, params }) => {
  await deleteTerm(userId, params.id);
  return new Response(null, { status: 204 });
});
