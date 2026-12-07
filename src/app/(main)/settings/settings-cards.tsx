"use client";

import { type ReactNode, useActionState } from "react";
import { logout } from "@/app/(auth)/actions";
import { type SettingsState, saveDisplayName, savePassword } from "./actions";

const INPUT =
  "mt-1 w-full border-2 border-ink bg-paper-2 px-3 py-2 text-ink outline-none focus:border-ok aria-invalid:border-danger read-only:text-ink-muted read-only:bg-transparent";

function Card({ title, tape, children }: { title: string; tape: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`card-${title}`} className="paper-card relative px-6 pt-6 pb-6">
      <span className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-2" style={{ background: tape }} />
      <h2 id={`card-${title}`} className="border-b-2 border-ink pb-2 font-serif text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Input({
  label,
  name,
  errors,
  note,
  ...props
}: { label: string; name: string; errors?: string[]; note?: string } & React.ComponentProps<"input">) {
  const id = `settings-${name}`;
  return (
    <div className="min-w-[200px] flex-1">
      <label htmlFor={id} className="text-xs font-bold text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? `${id}-error` : note ? `${id}-note` : undefined}
        className={INPUT}
        {...props}
      />
      {errors?.length ? (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-danger">
          {errors[0]}
        </p>
      ) : note ? (
        <p id={`${id}-note`} className="mt-1 text-xs text-ink-muted">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function Saved({ message }: { message?: string }) {
  return (
    <p role="status" className="min-h-5 text-sm font-medium text-ok">
      {message}
    </p>
  );
}

export function ProfileCard({ displayName, email }: { displayName: string; email: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveDisplayName, {});
  return (
    <Card title="プロフィール" tape="var(--tape)">
      <form action={action} className="mt-5 space-y-5" noValidate>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <Input
            label="表示名"
            name="displayName"
            required
            maxLength={50}
            autoComplete="nickname"
            defaultValue={state.values?.displayName ?? displayName}
            errors={state.fieldErrors?.displayName}
            note="画面右上に出る名前です。"
          />
          <button type="submit" disabled={pending} className="btn-primary mt-5">
            {pending ? "保存中…" : "保存する"}
          </button>
        </div>
        <Input
          label="メールアドレス"
          name="email"
          type="email"
          value={email}
          readOnly
          note="ログインに使うアドレス（変更はできません）"
        />
        <Saved message={state.saved} />
      </form>
    </Card>
  );
}

export function PasswordCard() {
  const [state, action, pending] = useActionState<SettingsState, FormData>(savePassword, {});
  return (
    <Card title="パスワード変更" tape="var(--tape-2)">
      {/* 変更できたら入力欄を空に戻す */}
      <form key={state.saved ?? "form"} action={action} className="mt-5 space-y-5" noValidate>
        <Input
          label="現在のパスワード"
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          errors={state.fieldErrors?.currentPassword}
        />
        <div className="flex flex-wrap gap-x-6 gap-y-5">
          <Input
            label="新しいパスワード"
            name="password"
            type="password"
            required
            autoComplete="new-password"
            errors={state.fieldErrors?.password}
            note="英字と数字を含む8文字以上"
          />
          <Input
            label="新しいパスワード（確認）"
            name="passwordConfirm"
            type="password"
            required
            autoComplete="new-password"
            errors={state.fieldErrors?.passwordConfirm}
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? "変更中…" : "変更する"}
          </button>
          <Saved message={state.saved} />
        </div>
      </form>
    </Card>
  );
}

export function LogoutCard({ email }: { email: string }) {
  return (
    <Card title="ログアウト" tape="rgb(255 154 31 / 0.9)">
      <p className="mt-5 text-sm">
        <span className="font-medium">{email}</span> でログイン中です。
      </p>
      <form action={logout} className="mt-5">
        <button type="submit" className="btn-secondary">
          ログアウト　→
        </button>
      </form>
    </Card>
  );
}
