import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { getAccount } from "@/server/services/account-service";
import { LogoutCard, PasswordCard, ProfileCard } from "./settings-cards";

export const metadata: Metadata = { title: "設定" };

// SC-80 設定（Figma「案B／設定（SC-80）」）。プロフィール・パスワード変更・ログアウトを紙のカードに分ける。

export default function SettingsPage() {
  return (
    <section className="fade-in pb-20">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2 pt-10 pb-2">
        <h1 className="heading-film text-6xl sm:text-7xl">設定</h1>
        <p className="pb-2 text-sm tracking-wide text-muted">アカウントの情報と、ログアウト。</p>
      </div>
      <Suspense fallback={<p className="mt-10 text-sm text-muted">読み込んでいます…</p>}>
        <Settings />
      </Suspense>
    </section>
  );
}

async function Settings() {
  const user = await getCurrentUser();
  const account = await getAccount(user.id);
  return (
    <div className="mt-8 grid items-start gap-x-10 gap-y-12 lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)]">
      <div className="grid gap-12">
        <ProfileCard displayName={account.displayName} email={account.email} />
        <PasswordCard />
      </div>
      <LogoutCard email={account.email} />
    </div>
  );
}
