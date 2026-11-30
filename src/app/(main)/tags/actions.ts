"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { tagCreateSchema, tagUpdateSchema } from "@/schemas/tag";
import { getCurrentUser } from "@/server/dal";
import { ConflictError, NotFoundError } from "@/server/errors";
import { createTag, deleteTag, updateTag } from "@/server/services/tag-service";

// SC-20 タグ管理の Server Action。業務ロジックは tag-service に任せ、終わったら画面を読み直す。

export type TagFormState = {
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** 追加できた時刻。フォームを空に戻すのに使う */
  savedAt?: number;
};

const text = (formData: FormData, key: string) => {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
};

export async function addTagAction(_prev: TagFormState, formData: FormData): Promise<TagFormState> {
  const user = await getCurrentUser();
  const parsed = tagCreateSchema.safeParse({
    name: text(formData, "name"),
    category: text(formData, "category"),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  try {
    await createTag(user.id, parsed.data);
  } catch (e) {
    if (e instanceof ConflictError) return { fieldErrors: { name: [e.message] } };
    throw e;
  }
  refresh();
  return { savedAt: Date.now() };
}

/** 行内の編集。うまくいかなければ、画面に出す文を返す */
export async function editTagAction(
  id: string,
  input: { name: string; category: string },
): Promise<string | null> {
  const user = await getCurrentUser();
  const parsed = tagUpdateSchema.safeParse(input);
  if (!parsed.success)
    return z.flattenError(parsed.error).fieldErrors.name?.[0] ?? "入力内容を確認してください";
  try {
    await updateTag(user.id, id, parsed.data);
  } catch (e) {
    if (e instanceof ConflictError) return e.message;
    if (e instanceof NotFoundError) return "このタグはもうありません。画面を読み直してください";
    throw e;
  }
  refresh();
  return null;
}

export async function deleteTagAction(id: string): Promise<string | null> {
  const user = await getCurrentUser();
  try {
    await deleteTag(user.id, id);
  } catch (e) {
    if (!(e instanceof NotFoundError)) throw e;
  }
  refresh();
  return null;
}
