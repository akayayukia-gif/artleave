import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { listCharacterOrder, listCharacterSuggestions } from "@/server/services/character-service";
import { listTags } from "@/server/services/tag-service";
import { CharacterForm } from "../character-form";

export const metadata: Metadata = { title: "キャラを追加" };

// SC-12 キャラクター作成
export default function NewCharacterPage() {
  return (
    <section className="fade-in pt-8">
      <Link href="/" className="text-sm text-muted hover:text-text">
        ← 図鑑へ戻る
      </Link>
      <h1 className="heading-film mt-2 text-5xl">キャラを追加</h1>
      <Suspense fallback={<p className="py-10 text-muted">記入用紙を用意しています…</p>}>
        <NewForm />
      </Suspense>
    </section>
  );
}

async function NewForm() {
  const user = await getCurrentUser();
  const [order, { items: tags }, suggestions] = await Promise.all([
    listCharacterOrder(user.id),
    listTags(user.id),
    listCharacterSuggestions(user.id),
  ]);
  return (
    <CharacterForm
      initial={{
        no: order.length + 1,
        name: "",
        nameKana: "",
        age: "",
        species: "",
        faction: "",
        personality: "",
        profile: "",
        tagIds: [],
      }}
      tags={tags.map(({ id, name }) => ({ id, name }))}
      suggestions={suggestions}
    />
  );
}
