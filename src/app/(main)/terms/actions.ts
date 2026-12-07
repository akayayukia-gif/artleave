"use server";

import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { termCreateSchema, termUpdateSchema } from "@/schemas/term";
import { getCurrentUser } from "@/server/dal";
import { ConflictError, InvalidInputError, NotFoundError } from "@/server/errors";
import { createTerm, deleteTerm, updateTerm } from "@/server/services/term-service";

// 世界観・用語集（SC-30・SC-31）の Server Action。業務ロジックは term-service に任せる。

export type TermFormState = {
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const text = (formData: FormData, key: string) => {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
};

/** 作成と更新の両方を受け持つ。フォームに id があれば更新 */
export async function saveTerm(_prev: TermFormState, formData: FormData): Promise<TermFormState> {
  const user = await getCurrentUser();
  const id = text(formData, "id");
  const data = {
    name: text(formData, "name"),
    description: text(formData, "description"),
    // 親はフォームにあるとき（作成時）だけ渡す。編集では今の親のまま
    ...(formData.has("parentId") ? { parentId: text(formData, "parentId") || null } : {}),
    characterIds: formData
      .getAll("characterIds")
      .filter((v): v is string => typeof v === "string" && v !== ""),
  };
  const parsed = id ? termUpdateSchema.safeParse(data) : termCreateSchema.safeParse(data);
  if (!parsed.success) {
    return { message: "入力内容を確認してください", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  let savedId: string;
  try {
    savedId = id
      ? (await updateTerm(user.id, id, termUpdateSchema.parse(data))).id
      : (await createTerm(user.id, termCreateSchema.parse(data))).id;
  } catch (e) {
    if (e instanceof InvalidInputError)
      return { message: e.message, fieldErrors: { [e.field]: [e.message] } };
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  redirect(`/terms/${savedId}`);
}

/** ツリーのドラッグで、親と並び順を変える。うまくいかなければ画面に出す文を返す */
export async function moveTerm(
  id: string,
  parentId: string | null,
  sortOrder: number,
): Promise<string | null> {
  const user = await getCurrentUser();
  const parsed = termUpdateSchema.safeParse({ parentId, sortOrder });
  if (!parsed.success) return "移動できませんでした";
  try {
    await updateTerm(user.id, id, parsed.data);
  } catch (e) {
    if (e instanceof InvalidInputError || e instanceof NotFoundError) return e.message;
    throw e;
  }
  refresh();
  return null;
}

/** 削除して、親の用語（なければ一覧）へ戻る */
export async function removeTerm(id: string, parentId: string | null): Promise<string | null> {
  const user = await getCurrentUser();
  try {
    await deleteTerm(user.id, id);
  } catch (e) {
    if (e instanceof ConflictError) return e.message;
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  redirect(parentId ? `/terms/${parentId}` : "/terms");
}
