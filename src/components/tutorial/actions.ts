"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/dal";
import { finishTutorial, restartTutorial, startTutorial } from "@/server/services/tutorial-service";

export async function startTutorialAction() {
  const user = await getCurrentUser();
  return startTutorial(user.id);
}

export async function finishTutorialAction() {
  const user = await getCurrentUser();
  await finishTutorial(user.id);
}

/** 設定の「もう一度見る」 */
export async function restartTutorialAction() {
  const user = await getCurrentUser();
  await restartTutorial(user.id);
  // 共通レイアウト（チュートリアルの出し分け）も描き直す
  refresh();
  redirect("/");
}
