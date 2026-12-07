import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// 結合テスト：パスワード再設定（F-01、ST-03、テスト仕様書 01-08）

const sent = vi.hoisted(() => [] as { to: string; text: string }[]);
vi.mock("@/server/mail", () => ({
  sendMail: async (m: { to: string; text: string }) => {
    sent.push(m);
  },
}));

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-reset-${Date.now()}`;
const email = (name: string) => `${prefix}-${name}@example.com`;
const tokenOf = (text: string) => /\/password-reset\/([\w-]+)/.exec(text)?.[1] ?? "";
const flush = () => new Promise((r) => setTimeout(r, 0));

describe.skipIf(!hasDb)("password-reset-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser, verifyCredentials } = await import("@/server/services/auth-service");
  const { requestPasswordReset, isResetTokenValid, resetPassword, InvalidResetTokenError } = await import(
    "@/server/services/password-reset-service"
  );

  const register = (name: string) =>
    registerUser({
      displayName: name,
      email: email(name),
      password: "old12345",
      passwordConfirm: "old12345",
    });

  beforeAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });
  beforeEach(() => {
    sent.length = 0;
  });

  it("登録済みのアドレスにはリンクを送り、DBにはトークンのハッシュだけを残す", async () => {
    const u = await register("a");
    await requestPasswordReset(email("a"), "http://localhost:3000/");
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(email("a"));
    const token = tokenOf(sent[0].text);
    expect(sent[0].text).toContain(`http://localhost:3000/password-reset/${token}`);
    const rows = await db.passwordResetToken.findMany({ where: { userId: u.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].tokenHash).toHaveLength(64);
    expect(await isResetTokenValid(token)).toBe(true);
  });

  it("登録されていないアドレスでもエラーにせず、何も送らない", async () => {
    await expect(requestPasswordReset(email("nobody"), "http://x")).resolves.toBeUndefined();
    await flush();
    expect(sent).toHaveLength(0);
  });

  it("10分以内の再送はしない", async () => {
    await register("b");
    await requestPasswordReset(email("b"), "http://x");
    await requestPasswordReset(email("b"), "http://x");
    await flush();
    expect(sent).toHaveLength(1);
  });

  it("新しいパスワードを設定すると新しいパスワードでログインでき、古いものとリンクは使えなくなる", async () => {
    await register("c");
    await requestPasswordReset(email("c"), "http://x");
    await flush();
    const token = tokenOf(sent[0].text);
    await resetPassword(token, "new12345");
    expect(await verifyCredentials({ email: email("c"), password: "new12345" })).not.toBeNull();
    expect(await verifyCredentials({ email: email("c"), password: "old12345" })).toBeNull();
    expect(await isResetTokenValid(token)).toBe(false);
    await expect(resetPassword(token, "again1234")).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it("期限切れのリンクや、新しいリンクを送った後の古いリンクは使えない", async () => {
    const u = await register("d");
    await requestPasswordReset(email("d"), "http://x");
    await flush();
    const first = tokenOf(sent[0].text);
    // 10分の再送制限を過ぎたことにして、もう1通送る
    await db.passwordResetToken.updateMany({
      where: { userId: u.id },
      data: { createdAt: new Date(Date.now() - 11 * 60 * 1000) },
    });
    await requestPasswordReset(email("d"), "http://x");
    await flush();
    const second = tokenOf(sent[1].text);
    expect(await isResetTokenValid(first)).toBe(false);
    expect(await isResetTokenValid(second)).toBe(true);

    await db.passwordResetToken.updateMany({
      where: { userId: u.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await isResetTokenValid(second)).toBe(false);
    expect(await isResetTokenValid("でたらめ")).toBe(false);
  });
});
