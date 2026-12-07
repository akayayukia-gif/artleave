import { z } from "zod";
import { apiRoute } from "@/server/api";
import { ApiError } from "@/server/api-response";
import { MAX_FILE_SIZE, MAX_FILES } from "@/server/image";
import { addImages } from "@/server/services/board-service";

// B07 画像を貼る（multipart/form-data：file を複数、x・y は置く位置）

type Params = { id: string };
const at = z.object({
  x: z.coerce.number().int().min(-20000).max(20000).default(80),
  y: z.coerce.number().int().min(-20000).max(20000).default(80),
});

export const POST = apiRoute<Params>(async ({ request, userId, params }) => {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_FILES * MAX_FILE_SIZE + 1024 * 1024) {
    throw new ApiError(413, "FILE_TOO_LARGE", "一度に送れる量を超えています");
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "multipart/form-data で送ってください");
  }
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  const pos = at.parse({ x: form.get("x") ?? undefined, y: form.get("y") ?? undefined });
  const buffers = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  return Response.json({ items: await addImages(userId, params.id, buffers, pos) }, { status: 201 });
});
