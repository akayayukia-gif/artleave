import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { NotFoundError } from "@/server/errors";
import { getCharacter, listCharacterOrder } from "@/server/services/character-service";
import { Book } from "./book";

export const metadata: Metadata = { title: "キャラクター詳細" };

// SC-11 キャラクター詳細（本の見開き）
export default function CharacterPage({ params }: PageProps<"/characters/[id]">) {
  return (
    <section className="pb-6">
      <Suspense fallback={<p className="py-16 text-center text-muted">ページをひらいています…</p>}>
        <CharacterBook params={params} />
      </Suspense>
    </section>
  );
}

async function CharacterBook({ params }: { params: PageProps<"/characters/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const [character, order] = await Promise.all([
    getCharacter(user.id, id).catch((e) => {
      if (e instanceof NotFoundError) notFound();
      throw e;
    }),
    listCharacterOrder(user.id),
  ]);
  // 別のキャラへ移動したときに本を開き直すよう、キャラごとに作り直す
  return <Book key={character.id} initial={character} order={order} />;
}
