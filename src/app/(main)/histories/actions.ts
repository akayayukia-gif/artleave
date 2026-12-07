"use server";

import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/dal";
import { ConflictError, NotFoundError } from "@/server/errors";
import { restoreHistory } from "@/server/services/history-service";

// SC-61 「この変更の前に戻す」。戻したら、そのキャラ・用語の画面を開く

export async function restoreAction(id: string): Promise<string | null> {
  const user = await getCurrentUser();
  let target: { targetType: "character" | "term"; targetId: string };
  try {
    target = await restoreHistory(user.id, id);
  } catch (e) {
    if (e instanceof ConflictError) return e.message;
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  redirect(
    target.targetType === "character" ? `/characters/${target.targetId}` : `/terms/${target.targetId}`,
  );
}
