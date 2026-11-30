"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { characterCreateSchema, characterUpdateSchema } from "@/schemas/character";
import { tagCreateSchema } from "@/schemas/tag";
import { getCurrentUser } from "@/server/dal";
import { ConflictError, InvalidInputError, NotFoundError } from "@/server/errors";
import { createCharacter, deleteCharacter, updateCharacter } from "@/server/services/character-service";
import { createTag } from "@/server/services/tag-service";
import { removeFiles } from "@/server/storage";

// キャラクターの作成・編集・削除（SC-12）。画面から呼ぶ Server Action。業務ロジックは character-service に任せる。

export type CharacterFormState = {
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const TEXT_FIELDS = ["name", "nameKana", "age", "species", "faction", "personality", "profile"] as const;

function readForm(formData: FormData) {
  const data: Record<string, unknown> = {};
  for (const key of TEXT_FIELDS) {
    const v = formData.get(key);
    data[key] = typeof v === "string" ? v : "";
  }
  data.tagIds = formData.getAll("tagIds").filter((v): v is string => typeof v === "string" && v !== "");
  return data;
}

/** 作成と更新の両方を受け持つ。フォームに id があれば更新 */
export async function saveCharacter(
  _prev: CharacterFormState,
  formData: FormData,
): Promise<CharacterFormState> {
  const user = await getCurrentUser();
  const id = formData.get("id");
  const data = readForm(formData);
  const parsed =
    typeof id === "string" && id
      ? characterUpdateSchema.safeParse(data)
      : characterCreateSchema.safeParse(data);
  if (!parsed.success) {
    return { message: "入力内容を確認してください", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  let savedId: string;
  try {
    if (typeof id === "string" && id) {
      savedId = (await updateCharacter(user.id, id, parsed.data)).id;
    } else {
      savedId = (await createCharacter(user.id, characterCreateSchema.parse(data))).id;
    }
  } catch (e) {
    if (e instanceof InvalidInputError)
      return { message: e.message, fieldErrors: { [e.field]: [e.message] } };
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  redirect(`/characters/${savedId}`);
}

export async function removeCharacter(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  const id = formData.get("id");
  if (typeof id !== "string") notFound();
  try {
    const { filePaths } = await deleteCharacter(user.id, id);
    await removeFiles(filePaths);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  redirect("/");
}

/** 編集画面でタグをその場で作る。作ったタグ（または同名の既存タグがある旨）を返す */
export async function addTag(
  name: string,
): Promise<{ ok: true; tag: { id: string; name: string } } | { ok: false; message: string }> {
  const user = await getCurrentUser();
  const parsed = tagCreateSchema.safeParse({ name });
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "タグ名を確認してください" };
  try {
    const tag = await createTag(user.id, parsed.data);
    return { ok: true, tag: { id: tag.id, name: tag.name } };
  } catch (e) {
    if (e instanceof ConflictError) return { ok: false, message: e.message };
    throw e;
  }
}
