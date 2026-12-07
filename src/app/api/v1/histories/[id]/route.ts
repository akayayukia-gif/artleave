import { apiRoute } from "@/server/api";
import { getHistory } from "@/server/services/history-service";

// H02 履歴詳細（差分）（API設計書 4.11）

type Params = { id: string };

export const GET = apiRoute<Params>(async ({ userId, params }) =>
  Response.json(await getHistory(userId, params.id)),
);
