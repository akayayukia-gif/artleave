import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { illustrationSizeSchema } from "@/schemas/illustration";
import { apiRoute } from "@/server/api";
import { ApiError, queryOf } from "@/server/api-response";
import { getIllustrationFile, replaceIllustrationFile } from "@/server/services/illustration-service";

// I06 画像ファイル取得 ／ I04 画像の差し替え（API設計書 4.7）
// 非公開データなので、所有者を確認してからこのルートで返す（静的ファイルとしては配信しない）。

type Params = { id: string };

export const GET = apiRoute<Params>(async ({ request, userId, params }) => {
  const size = illustrationSizeSchema.parse(queryOf(request).size);
  const file = await getIllustrationFile(userId, params.id, size);
  const info = await stat(file.absolutePath).catch(() => null);
  if (!info) throw new ApiError(404, "NOT_FOUND", "画像ファイルが見つかりません");
  const body = Readable.toWeb(createReadStream(file.absolutePath)) as ReadableStream;
  return new Response(body, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(info.size),
      "Cache-Control": "private, max-age=86400",
      "Last-Modified": file.updatedAt.toUTCString(),
      "X-Content-Type-Options": "nosniff",
      ...(size === "original" ? { "Content-Disposition": "inline" } : {}),
    },
  });
});

export const PUT = apiRoute<Params>(async ({ request, userId, params }) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "multipart/form-data で送ってください");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ApiError(400, "VALIDATION_ERROR", "入力内容に誤りがあります", [
      { field: "file", message: "画像を選んでください" },
    ]);
  }
  return Response.json(
    await replaceIllustrationFile(userId, params.id, new Uint8Array(await file.arrayBuffer())),
  );
});
