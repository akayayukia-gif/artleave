import { apiRoute } from "@/server/api";
import { restoreHistory } from "@/server/services/history-service";

// H03 この変更の前の内容に戻す（API設計書 4.11）

type Params = { id: string };

export const POST = apiRoute<Params>(async ({ userId, params }) =>
  Response.json(await restoreHistory(userId, params.id)),
);
