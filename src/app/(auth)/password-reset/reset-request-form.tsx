"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { type FormState, sendResetMail } from "../actions";

export function ResetRequestForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(sendResetMail, {});

  if (state.done) {
    return (
      <>
        <h1 className="font-serif text-2xl font-bold">メールを確認してください</h1>
        <p className="mt-1 mb-5 text-xs tracking-wider text-ink-muted">No. 001 ── 再設定リンクを送りました</p>
        <p role="status" className="mb-6 text-sm leading-7">
          登録されているメールアドレスなら、再設定用のリンクを送りました。
          <br />
          30分以内にメールのリンクを開いてください。
        </p>
        <Link href="/login" className="btn-primary block w-full py-3.5 text-center">
          ログインへ戻る
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="font-serif text-2xl font-bold">パスワード再設定</h1>
      <p className="mt-1 mb-6 text-xs tracking-wider text-ink-muted">
        登録したメールアドレスに、再設定用のリンクを送ります
      </p>
      <form action={action} className="space-y-5" noValidate>
        <FormMessage message={state.message} />
        <Field
          label="メールアドレス"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
          errors={state.fieldErrors?.email}
        />
        <SubmitButton pending={pending}>リンクを送る　→</SubmitButton>
        <Link href="/login" className="inline-block text-sm text-ink-muted hover:text-ink">
          ← ログインへ戻る
        </Link>
      </form>
    </>
  );
}
