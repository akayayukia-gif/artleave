import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// メール送信（パスワード再設定で使う）。Gmail の SMTP にアプリパスワードで送る。
// SMTP_HOST が空のとき（開発中）は送らず、内容をサーバーのログに出す。

type Mail = { to: string; subject: string; text: string };

let transporter: Transporter | undefined;

function getTransporter() {
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporter;
}

export async function sendMail(mail: Mail): Promise<void> {
  if (!process.env.SMTP_HOST) {
    console.info(
      `[mail] SMTP_HOST が未設定のため送信せずに表示します\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}`,
    );
    return;
  }
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || `Artリーブ <${process.env.SMTP_USER}>`,
    ...mail,
  });
}
