import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { listTermTree } from "@/server/services/term-service";
import { TermTree } from "./term-tree";

// SC-30 世界観・用語集（Figma「案B／世界観・用語集（SC-30）」）。
// 左に用語のツリー、右に選んだ用語の詳細（children）を出す。

export default function TermsLayout({ children }: LayoutProps<"/terms">) {
  return (
    <section className="fade-in pb-20">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3 pt-10 pb-2">
        <h1 className="heading-film text-5xl sm:text-6xl">世界観・用語集</h1>
        <Link href="/terms/new" className="btn-primary ml-auto">
          ＋ 用語を追加
        </Link>
      </div>
      <div className="grid items-start gap-8 pt-6 lg:grid-cols-[300px_1fr]">
        <Suspense fallback={<div className="paper-card h-64 animate-pulse" />}>
          <Tree />
        </Suspense>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

async function Tree() {
  const user = await getCurrentUser();
  const { items, total } = await listTermTree(user.id);
  return <TermTree tree={items} total={total} />;
}
