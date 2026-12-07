"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { type FormState, setNewPassword } from "../../actions";

export function NewPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setNewPassword, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage message={state.message} />
      <input type="hidden" name="token" value={token} />
      <Field
        label="新しいパスワード"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.password}
      />
      <Field
        label="新しいパスワード（確認）"
        name="passwordConfirm"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.passwordConfirm}
      />
      <SubmitButton pending={pending}>設定する　→</SubmitButton>
      <Link href="/login" className="inline-block text-sm text-ink-muted hover:text-ink">
        ← ログインへ戻る
      </Link>
    </form>
  );
}
