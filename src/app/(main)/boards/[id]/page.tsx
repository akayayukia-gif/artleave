import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { NotFoundError } from "@/server/errors";
import { getBoard } from "@/server/services/board-service";
import { listCharacterPicks } from "@/server/services/character-service";
import { BoardCanvas } from "./board-canvas";

export const metadata: Metadata = { title: "資料ボード" };

// SC-16 資料ボード（Figma「案B／資料ボード（SC-15）」）。画像・付箋・リンクを自由に貼る。

export default function BoardPage({ params }: PageProps<"/boards/[id]">) {
  return (
    <section className="pb-10">
      <Suspense fallback={<p className="py-16 text-center text-muted">ボードをひらいています…</p>}>
        <Board params={params} />
      </Suspense>
    </section>
  );
}

async function Board({ params }: { params: PageProps<"/boards/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const [board, characters] = await Promise.all([
    getBoard(user.id, id).catch((e) => {
      if (e instanceof NotFoundError) notFound();
      throw e;
    }),
    listCharacterPicks(user.id),
  ]);
  return <BoardCanvas key={board.id} initial={board} allCharacters={characters} />;
}
