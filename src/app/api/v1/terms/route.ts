import { termCreateSchema } from "@/schemas/term";
import { apiRoute } from "@/server/api";
import { readJson } from "@/server/api-response";
import { createTerm, listTermTree } from "@/server/services/term-service";

// W01 用語ツリー ／ W02 用語作成（API設計書 4.4）

export const GET = apiRoute(async ({ userId }) => {
  return Response.json(await listTermTree(userId));
});

export const POST = apiRoute(async ({ request, userId }) => {
  const input = termCreateSchema.parse(await readJson(request));
  const term = await createTerm(userId, input);
  return Response.json(term, { status: 201, headers: { Location: `/api/v1/terms/${term.id}` } });
});
