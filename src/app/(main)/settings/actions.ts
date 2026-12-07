"use server";

import { refresh } from "next/cache";
import { isTheme } from "@/lib/theme";
import { displayNameUpdateSchema, passwordChangeSchema } from "@/schemas/auth";
import { getCurrentUser } from "@/server/dal";
import {
  changePassword,
  updateDisplayName,
  updateTheme,
  WrongPasswordError,
} from "@/server/services/account-service";

export type SettingsState = {
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
  /** 保存できたときの案内 */
  saved?: string;
};

const text = (f: FormData, n: string) => {
  const v = f.get(n);
  return typeof v === "string" ? v : "";
};

export async function saveDisplayName(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  const values = { displayName: text(formData, "displayName") };
  const parsed = displayNameUpdateSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors, values };
  await updateDisplayName(user.id, parsed.data.displayName);
  // 画面右上の表示名も変える
  refresh();
  return { saved: "表示名を保存しました", values: { displayName: parsed.data.displayName } };
}

export async function savePassword(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await getCurrentUser();
  const parsed = passwordChangeSchema.safeParse({
    currentPassword: text(formData, "currentPassword"),
    password: text(formData, "password"),
    passwordConfirm: text(formData, "passwordConfirm"),
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  try {
    await changePassword(user.id, parsed.data.currentPassword, parsed.data.password);
  } catch (e) {
    if (e instanceof WrongPasswordError) return { fieldErrors: { currentPassword: [e.message] } };
    throw e;
  }
  return { saved: "パスワードを変更しました。次のログインから新しいパスワードを使います。" };
}

/** テーマを保存する。画面への反映はブラウザ側で先に済ませている */
export async function saveTheme(theme: string): Promise<void> {
  const user = await getCurrentUser();
  if (!isTheme(theme)) return;
  await updateTheme(user.id, theme);
}
