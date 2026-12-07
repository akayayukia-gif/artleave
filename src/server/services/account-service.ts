import "server-only";
import { hash, verify } from "@node-rs/argon2";
import type { Theme } from "@/lib/theme";
import { isTheme } from "@/lib/theme";
import { db } from "@/server/db";
import { ARGON2_OPTIONS } from "@/server/services/auth-service";

// 設定（F-12、SC-80）：自分のアカウント情報の表示と変更

export class WrongPasswordError extends Error {
  constructor() {
    super("現在のパスワードが違います");
  }
}

export async function getAccount(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, displayName: true, settings: { select: { theme: true } } },
  });
  const theme: Theme = isTheme(user.settings?.theme) ? user.settings.theme : "light";
  return { id: user.id, email: user.email, displayName: user.displayName, theme };
}

/** そのユーザーのテーマ（設定がなければ標準の light） */
export async function getTheme(userId: string): Promise<Theme> {
  const s = await db.userSetting.findUnique({ where: { userId }, select: { theme: true } });
  return isTheme(s?.theme) ? s.theme : "light";
}

export async function updateTheme(userId: string, theme: Theme): Promise<void> {
  await db.userSetting.upsert({ where: { userId }, create: { userId, theme }, update: { theme } });
}

export async function updateDisplayName(userId: string, displayName: string): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { displayName } });
}

/** 現在のパスワードを確かめてから変更する */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await verify(user.passwordHash, currentPassword))) throw new WrongPasswordError();
  await db.user.update({
    where: { id: userId },
    data: { passwordHash: await hash(newPassword, ARGON2_OPTIONS) },
  });
}
