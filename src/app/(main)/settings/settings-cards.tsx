"use client";

import { type ReactNode, useActionState, useState, useTransition } from "react";
import { logout } from "@/app/(auth)/actions";
import { restartTutorialAction } from "@/components/tutorial/actions";
import { applyTheme, type Theme } from "@/lib/theme";
import { type SettingsState, saveDisplayName, savePassword, saveTheme } from "./actions";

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
      <div className="mt-6 border-t border-ink/20 pt-4">
        <p className="text-sm">
          使い方をもう一度見たいときは、サンプル入りのチュートリアルを最初から見られます。
        </p>
        <form action={restartTutorialAction} className="mt-3">
          <button type="submit" className="btn-secondary">
            チュートリアルをもう一度見る
          </button>
        </form>
      </div>
    </Card>
  );
}

// テーマの見本。どちらのテーマで見ても同じ色で描くので、変数ではなく色を直接書く
const THEME_OPTIONS: {
  value: Theme;
  label: string;
  note: string;
  desk: string;
  bar: string;
  paper: string;
  accent: string;
}[] = [
  {
    value: "light",
    label: "黄色ポップ",
    note: "黄色の机に黒い線、ピンクの差し色",
    desk: "#f8d81d",
    bar: "#121212",
    paper: "#fffdf5",
    accent: "#ff2e88",
  },
  {
    value: "dark",
    label: "深緑のフィルム",
    note: "夜の黒板のような深緑に、古い紙の色",
    desk: "#1d2f29",
    bar: "#14201c",
    paper: "#ece6d8",
    accent: "#c9a85a",
  },
];

export function ThemeCard({ theme }: { theme: Theme }) {
  const [current, setCurrent] = useState(theme);
  const [pending, startTransition] = useTransition();
  const choose = (t: Theme) => {
    setCurrent(t);
    applyTheme(t); // 選んだ瞬間に画面へ反映し、保存はそのあとで行う
    startTransition(() => saveTheme(t));
  };
  return (
    <Card title="テーマ" tape="rgb(180 155 255 / 0.9)">
      <fieldset className="mt-5">
        <legend className="sr-only">テーマ</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {THEME_OPTIONS.map((o) => (
            <label
              key={o.value}
              className="group cursor-pointer border-2 border-ink p-2 has-checked:outline-3 has-checked:outline-offset-2 has-checked:outline-ok has-focus-visible:outline-3 has-focus-visible:outline-ok"
            >
              <input
                type="radio"
                name="theme"
                value={o.value}
                checked={current === o.value}
                onChange={() => choose(o.value)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="relative block h-24 overflow-hidden"
                style={{ background: o.desk }}
              >
                <span className="absolute inset-x-0 top-0 h-4" style={{ background: o.bar }} />
                <span className="absolute top-4 inset-x-0 h-0.5" style={{ background: o.accent }} />
                <span className="absolute top-8 left-4 h-12 w-14 -rotate-3" style={{ background: o.paper }} />
                <span className="absolute top-9 left-22 h-11 w-20 rotate-2" style={{ background: o.paper }} />
              </span>
              <span className="mt-2 flex items-center justify-between gap-2">
                <span className="font-bold">{o.label}</span>
                {current === o.value && <span className="text-xs font-bold text-ok">使用中</span>}
              </span>
              <span className="mt-0.5 block text-xs text-ink-muted">{o.note}</span>
            </label>
          ))}
        </div>
        <p role="status" className="mt-3 min-h-5 text-xs text-ink-muted">
          {pending ? "保存しています…" : "選んだ瞬間に切り替わり、次からもこのテーマで開きます。"}
        </p>
      </fieldset>
    </Card>
  );
}
