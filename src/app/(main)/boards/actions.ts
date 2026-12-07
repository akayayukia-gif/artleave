"use server";

import { redirect } from "next/navigation";
import { boardCreateSchema } from "@/schemas/board";
import { getCurrentUser } from "@/server/dal";
import { createBoard, deleteBoard } from "@/server/services/board-service";

export type NewBoardState = { error?: string; name?: string };

export async function createBoardAction(_prev: NewBoardState, formData: FormData): Promise<NewBoardState> {
  const user = await getCurrentUser();
  const name = String(formData.get("name") ?? "");
  const characterId = String(formData.get("characterId") ?? "");
  const parsed = boardCreateSchema.safeParse({ name, characterIds: characterId ? [characterId] : [] });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, name };
  const board = await createBoard(user.id, parsed.data);
  redirect(`/boards/${board.id}`);
}

export async function deleteBoardAction(id: string): Promise<void> {
  const user = await getCurrentUser();
  await deleteBoard(user.id, id);
  redirect("/boards");
}
