"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { type FormState, login } from "../actions";

export function LoginForm() {
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/";
  const justReset = params.get("reset") === "1";
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});

  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage message={state.message} />
      {justReset && !state.message && (
        <p role="status" className="border border-ok/50 bg-ok/10 px-3 py-2 text-sm text-ink">
          パスワードを変更しました。新しいパスワードでログインしてください。
        </p>
      )}
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <Field
        label="メールアドレス"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <Field
        label="パスワード"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
      />
      <SubmitButton pending={pending}>ひらく　→</SubmitButton>
      <div className="flex justify-between text-sm">
        <Link href="/signup" className="font-medium text-ok hover:underline">
          新規登録
        </Link>
        <Link href="/password-reset" className="text-ink-muted hover:text-ink">
          パスワードを忘れた方
        </Link>
      </div>
    </form>
  );
}
