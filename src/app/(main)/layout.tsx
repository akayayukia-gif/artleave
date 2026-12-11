import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { GlobalNav } from "@/components/global-nav";
import { TutorialGate } from "@/components/tutorial/tutorial-gate";
import { UserMenu } from "@/components/user-menu";

// ログイン後の画面の共通レイアウト（画面設計書 2. 共通レイアウト、Figma 案A）
// ヘッダー・ナビは事前に描画しておき、ログイン情報が必要な部分だけ <Suspense> で後から表示する。
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 border-b-4 border-header-line bg-header backdrop-blur">
        {/* 狭い画面：1段目にロゴとログアウト、2段目にメニューを折り返して全部見せる */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1 px-4 pt-2 pb-1.5 sm:px-8 md:h-16 md:flex-nowrap md:py-0">
          <Link href="/" className="shrink-0">
            <Image
              src="/brand/logo-white.png"
              alt="Artリーブ"
              width={1290}
              height={572}
              priority
              className="h-11 w-auto"
            />
          </Link>
          {/* 現在のURLを読むので、URLが決まらない画面（/characters/[id] など）でも事前描画できるよう囲む */}
          <Suspense fallback={<GlobalNav static />}>
            <GlobalNav />
          </Suspense>
          <Suspense fallback={<span className="h-5 w-24 animate-pulse bg-white/10" />}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-8">{children}</main>
      {/* 初回チュートリアル（終えた人には何も出さない） */}
      <Suspense fallback={null}>
        <TutorialGate />
      </Suspense>
    </div>
  );
}
