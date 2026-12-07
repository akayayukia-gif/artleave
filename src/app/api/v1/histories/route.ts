import { historyListQuerySchema, sinceOf } from "@/schemas/history";
import { apiRoute } from "@/server/api";
import { queryOf } from "@/server/api-response";
import { listHistories } from "@/server/services/history-service";

// H01 変更履歴一覧（API設計書 4.11）

export const GET = apiRoute(async ({ request, userId }) => {
  const q = historyListQuerySchema.parse(queryOf(request));
  return Response.json(await listHistories(userId, { ...q, since: sinceOf(q.period) }));
});
