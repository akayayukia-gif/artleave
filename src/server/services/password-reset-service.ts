import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { db } from "@/server/db";
import { sendMail } from "@/server/mail";
import { loginLimiter } from "@/server/rate-limit";
import { ARGON2_OPTIONS } from "@/server/services/auth-service";

// パスワード再設定（F-01、SC-03／SC-04、状態遷移 ST-03）
// トークンはランダムな32バイト。メールにはトークンそのもの、DBには SHA-256 のハッシュだけを残す。

const TOKEN_TTL_MS = 30 * 60 * 1000;
/** 同じユーザーへの送信は10分に1回まで */
const RESEND_INTERVAL_MS = 10 * 60 * 1000;

export class InvalidResetTokenError extends Error {
  constructor() {
    super("リンクの有効期限が切れています");
  }
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * 再設定メールを送る（A04）。登録されていないメールアドレスでも、呼び出し元には何も知らせない。
 * @param baseUrl メール内のリンクの先頭（例：https://artleave.example.com）
 */
export async function requestPasswordReset(email: string, baseUrl: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, displayName: true },
  });
  if (!user) return;

  const latest = await db.passwordResetToken.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (latest && Date.now() - latest.createdAt.getTime() < RESEND_INTERVAL_MS) return;

  const token = randomBytes(32).toString("base64url");
  await db.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MS) },
  });

  const url = `${baseUrl.replace(/\/$/, "")}/password-reset/${token}`;
  // 送信を待つと、登録の有無が応答時間の差でわかってしまうので、待たずに返す
  sendMail({
    to: user.email,
    subject: "【Artリーブ】パスワード再設定のご案内",
    text: [
      `${user.displayName} さん`,
      "",
      "パスワード再設定のリクエストを受け付けました。",
      "下のリンクを開いて、新しいパスワードを設定してください。",
      "",
      url,
      "",
      "このリンクの有効期限は30分です。",
      "心当たりがない場合は、このメールを破棄してください。パスワードは変わりません。",
      "",
      "── Artリーブ",
    ].join("\n"),
  }).catch((e) => console.error("[mail] 再設定メールの送信に失敗しました", e));
}

/** 有効なトークン（未使用・期限内・そのユーザーの最新）なら、そのレコードを返す */
async function findValidToken(token: string) {
  if (!token || token.length > 100) return null;
  const row = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, usedAt: true, expiresAt: true, createdAt: true },
  });
  if (!row || row.usedAt || row.expiresAt <= new Date()) return null;
  const newer = await db.passwordResetToken.count({
    where: { userId: row.userId, createdAt: { gt: row.createdAt } },
  });
  return newer === 0 ? row : null;
}

/** SC-04 を開いたときの確認。有効なら true */
export async function isResetTokenValid(token: string): Promise<boolean> {
  return (await findValidToken(token)) !== null;
}

/** 新しいパスワードを設定する（A05）。無効なトークンなら InvalidResetTokenError */
export async function resetPassword(token: string, password: string): Promise<void> {
  const row = await findValidToken(token);
  if (!row) throw new InvalidResetTokenError();
  const passwordHash = await hash(password, ARGON2_OPTIONS);

  const user = await db.$transaction(async (tx) => {
    // 同時に2回送られても1回しか通さない
    const used = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (used.count === 0) throw new InvalidResetTokenError();
    return tx.user.update({ where: { id: row.userId }, data: { passwordHash }, select: { email: true } });
  });
  // ロック中でも、新しいパスワードですぐログインできるようにする
  loginLimiter.reset(`email:${user.email}`);
}
