import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 結合テスト：設定（F-12、SC-80）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-account-${Date.now()}`;

describe.skipIf(!hasDb)("account-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser, verifyCredentials } = await import("@/server/services/auth-service");
  const { getAccount, getTheme, updateTheme, updateDisplayName, changePassword, WrongPasswordError } =
    await import("@/server/services/account-service");
  const email = `${prefix}@example.com`;
  let userId = "";

  beforeAll(async () => {
    const u = await registerUser({
      displayName: "前の名前",
      email,
      password: "old12345",
      passwordConfirm: "old12345",
    });
    userId = u.id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  it("表示名を変更できる", async () => {
    await updateDisplayName(userId, "新しい名前");
    expect(await getAccount(userId)).toMatchObject({ email, displayName: "新しい名前" });
  });

  it("現在のパスワードが違うと変更できない", async () => {
    await expect(changePassword(userId, "wrong1234", "new12345")).rejects.toBeInstanceOf(WrongPasswordError);
    expect(await verifyCredentials({ email, password: "old12345" })).not.toBeNull();
  });

  it("パスワードを変更すると新しいパスワードでだけログインできる", async () => {
    await changePassword(userId, "old12345", "new12345");
    expect(await verifyCredentials({ email, password: "new12345" })).not.toBeNull();
    expect(await verifyCredentials({ email, password: "old12345" })).toBeNull();
  });

  it("テーマは標準が黄色（light）で、深緑（dark）に切り替えて保存できる", async () => {
    expect(await getTheme(userId)).toBe("light");
    await updateTheme(userId, "dark");
    expect(await getTheme(userId)).toBe("dark");
    expect((await getAccount(userId)).theme).toBe("dark");
  });
});
