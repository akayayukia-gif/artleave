import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { NotFoundError } from "@/server/errors";
import {
  getCharacter,
  listCharacterOrder,
  listCharacterSuggestions,
} from "@/server/services/character-service";
import { listTags } from "@/server/services/tag-service";
import { CharacterForm } from "../../character-form";

export const metadata: Metadata = { title: "キャラを編集" };

// SC-12 キャラクター編集
export default function EditCharacterPage({ params }: PageProps<"/characters/[id]/edit">) {
  return (
    <section className="fade-in pt-8">
      <Suspense fallback={<p className="py-10 text-muted">記入用紙を用意しています…</p>}>
        <EditForm params={params} />
      </Suspense>
    </section>
  );
}

async function EditForm({ params }: { params: PageProps<"/characters/[id]/edit">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const character = await getCharacter(user.id, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const [order, { items: tags }, suggestions] = await Promise.all([
    listCharacterOrder(user.id),
    listTags(user.id),
    listCharacterSuggestions(user.id),
  ]);
  const c = character;
  return (
    <>
      <Link href={`/characters/${c.id}`} className="text-sm text-muted hover:text-text">
        ← {c.name}のページへ戻る
      </Link>
      <h1 className="heading-film mt-2 text-5xl">{c.name}を編集</h1>
      <CharacterForm
        initial={{
          id: c.id,
          no: order.findIndex((o) => o.id === c.id) + 1,
          name: c.name,
          nameKana: c.nameKana ?? "",
          age: c.age ?? "",
          species: c.species ?? "",
          faction: c.faction ?? "",
          personality: c.personality ?? "",
          profile: c.profile ?? "",
          tagIds: c.tags.map((t) => t.id),
          mainImageUrl:
            (c.illustrations.find((i) => i.id === c.mainIllustrationId) ?? c.illustrations[0])?.displayUrl ??
            null,
        }}
        tags={tags.map(({ id, name }) => ({ id, name }))}
        suggestions={suggestions}
      />
    </>
  );
}
