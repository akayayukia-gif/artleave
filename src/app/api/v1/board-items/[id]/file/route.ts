import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { z } from "zod";
import { apiRoute } from "@/server/api";
import { ApiError, queryOf } from "@/server/api-response";
import { getItemFile } from "@/server/services/board-service";

// B11 ボードに貼った画像の取得（所有者を確認してから返す）

type Params = { id: string };
const sizeSchema = z.enum(["thumb", "display"]).default("display");

export const GET = apiRoute<Params>(async ({ request, userId, params }) => {
  const size = sizeSchema.parse(queryOf(request).size);
  const file = await getItemFile(userId, params.id, size);
  const info = await stat(file.absolutePath).catch(() => null);
  if (!info) throw new ApiError(404, "NOT_FOUND", "画像ファイルが見つかりません");
  return new Response(Readable.toWeb(createReadStream(file.absolutePath)) as ReadableStream, {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(info.size),
      "Cache-Control": "private, max-age=86400",
      "Last-Modified": file.updatedAt.toUTCString(),
      "X-Content-Type-Options": "nosniff",
    },
  });
});
