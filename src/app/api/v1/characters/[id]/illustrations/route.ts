import { illustrationUploadSchema } from "@/schemas/illustration";
import { apiRoute } from "@/server/api";
import { ApiError } from "@/server/api-response";
import { MAX_FILE_SIZE, MAX_FILES } from "@/server/image";
import { listIllustrations, uploadIllustrations } from "@/server/services/illustration-service";

// I01 一覧 ／ I02 アップロード（API設計書 4.7）

type Params = { id: string };

export const GET = apiRoute<Params>(async ({ userId, params }) => {
  return Response.json({ items: await listIllustrations(userId, params.id) });
});

export const POST = apiRoute<Params>(async ({ request, userId, params }) => {
  // 本文を読む前に、明らかに大きすぎる送信を断る（10枚×20MB＋余白）
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_FILES * MAX_FILE_SIZE + 1024 * 1024) {
    throw new ApiError(413, "FILE_TOO_LARGE", "一度に送れる量を超えています");
  }
  const form = await readForm(request);
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  const input = illustrationUploadSchema.parse({
    kindLabel: form.get("kindLabel") ?? undefined,
    caption: form.get("caption") ?? undefined,
  });
  const buffers = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const items = await uploadIllustrations(userId, params.id, buffers, input);
  return Response.json({ items }, { status: 201 });
});

async function readForm(request: Request): Promise<FormData> {
  try {
    return await request.formData();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "multipart/form-data で送ってください");
  }
}
