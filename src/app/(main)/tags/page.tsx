import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { listTags } from "@/server/services/tag-service";
import { TagBoard } from "./tag-board";

export const metadata: Metadata = { title: "タグ管理" };

// SC-20 タグ管理（Figma「案B／タグ管理（SC-20）」）。タグを分類ごとに紙1枚にまとめて並べる。

export default function TagsPage() {
  return (
    <section className="fade-in pb-20">
      <Suspense fallback={<Heading />}>
        <Tags />
      </Suspense>
    </section>
  );
}

function Heading({ count }: { count?: number }) {
  return (
    <div className="flex flex-wrap items-end gap-x-8 gap-y-2 pt-10 pb-2">
      <h1 className="heading-film text-6xl sm:text-7xl">タグ</h1>
      <p className="pb-2 text-sm tracking-wide text-muted">
        {count === undefined
          ? "読み込んでいます…"
          : `${count}個のタグ ── 分類ごとにまとめて、キャラを探す手がかりにする。`}
      </p>
    </div>
  );
}

async function Tags() {
  const user = await getCurrentUser();
  const { items } = await listTags(user.id);
  return (
    <>
      <Heading count={items.length} />
      <TagBoard
        tags={items.map(({ id, name, category, characterCount }) => ({ id, name, category, characterCount }))}
      />
    </>
  );
}
