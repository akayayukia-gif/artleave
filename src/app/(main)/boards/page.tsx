import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BoardPreview, countsLabel } from "@/components/board-preview";
import { getCurrentUser } from "@/server/dal";
import { type BoardSummary, listBoards } from "@/server/services/board-service";
import { NewBoardForm } from "./new-board-form";

export const metadata: Metadata = { title: "資料" };

// SC-15 資料ボード一覧（Figma「案B／資料ボード一覧」）。ボードを縮小表示のカードで並べる。

export default function BoardsPage() {
  return (
    <section className="fade-in pb-20">
      <Suspense fallback={<Heading />}>
        <Boards />
      </Suspense>
    </section>
  );
}

function Heading({ count }: { count?: number }) {
  return (
    <div className="flex flex-wrap items-end gap-x-8 gap-y-2 pt-10 pb-2">
      <h1 className="heading-film text-6xl sm:text-7xl">資料</h1>
      <p className="pb-2 text-sm tracking-wide text-muted">
        {count === undefined
          ? "読み込んでいます…"
          : `${count}つのボード ── 写真・付箋・リンクを貼って、描くときに見返す。`}
      </p>
    </div>
  );
}

async function Boards() {
  const user = await getCurrentUser();
  const boards = await listBoards(user.id);
  return (
    <>
      <Heading count={boards.length} />
      <ul className="mt-8 grid gap-x-9 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {boards.map((b) => (
          <li key={b.id}>
            <BoardCard board={b} />
          </li>
        ))}
        <li>
          <NewBoardForm />
        </li>
      </ul>
    </>
  );
}

function BoardCard({ board: b }: { board: BoardSummary }) {
  const date = new Date(b.updatedAt).toLocaleDateString("ja-JP", {
    month: "long",
    day: "numeric",
    timeZone: "Asia/Tokyo",
  });
  return (
    <Link
      href={`/boards/${b.id}`}
      className="paper-card block p-3.5 transition hover:-translate-y-0.5 focus-visible:-translate-y-0.5"
    >
      <BoardPreview items={b.preview} label={b.name} />
      <h2 className="mt-3 font-serif text-lg font-bold">{b.name}</h2>
      <p className="mt-0.5 text-xs text-ink-muted">
        {countsLabel(b.counts)} ／ {date}に更新
      </p>
      {b.characters.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="紐づいたキャラ">
          {b.characters.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-1.5 border-[1.5px] border-ink bg-paper-2 py-0.5 pr-2 pl-0.5 text-xs font-bold"
            >
              {c.thumbnailUrl ? (
                // biome-ignore lint/performance/noImgElement: 小さなサムネイル
                <img src={c.thumbnailUrl} alt="" className="size-5 rounded-full object-cover" />
              ) : (
                <span className="size-5 rounded-full bg-ink/20" />
              )}
              {c.name}
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}
