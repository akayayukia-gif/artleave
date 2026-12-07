import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isResetTokenValid } from "@/server/services/password-reset-service";
import { NewPasswordForm } from "./new-password-form";

// URL にトークンが入っているので、移動先のサイトへ Referer で漏らさない
export const metadata: Metadata = { title: "新しいパスワード", referrer: "no-referrer" };

// SC-04 パスワード再設定（新パスワード入力）
export default function NewPasswordPage({ params }: PageProps<"/password-reset/[token]">) {
  return (
    <Suspense fallback={<p className="text-sm text-ink-muted">確認しています…</p>}>
      <TokenGate params={params} />
    </Suspense>
  );
}

async function TokenGate({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await isResetTokenValid(token))) {
    // 期限切れ・使用済み・新しいリンクを送った後の古いリンクは、理由を分けずに同じ表示にする（ST-03）
    return (
      <>
        <h1 className="font-serif text-2xl font-bold">リンクの期限切れ</h1>
        <p className="mt-1 mb-5 text-xs tracking-wider text-ink-muted">
          No. 001 ── もう一度やり直してください
        </p>
        <p role="alert" className="mb-6 text-sm leading-7">
          リンクの有効期限が切れています。
          <br />
          お手数ですが、もう一度再設定メールを送ってください。
        </p>
        <Link href="/password-reset" className="btn-primary block w-full py-3.5 text-center">
          再設定メールを送る　→
        </Link>
        <Link href="/login" className="mt-5 inline-block text-sm text-ink-muted hover:text-ink">
          ← ログインへ戻る
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="font-serif text-2xl font-bold">新しいパスワード</h1>
      <p className="mt-1 mb-6 text-xs tracking-wider text-ink-muted">
        英字と数字を含む8文字以上で入力してください
      </p>
      <NewPasswordForm token={token} />
    </>
  );
}
