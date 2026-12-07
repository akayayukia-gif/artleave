import type { Metadata } from "next";
import { Suspense } from "react";
import { isUuid } from "@/schemas/common";
import { getCurrentUser } from "@/server/dal";
import { listCharacterPicks } from "@/server/services/character-service";
import { listTermOptions } from "@/server/services/term-service";
import { TermForm } from "../term-form";

export const metadata: Metadata = { title: "用語を追加" };

// SC-31 用語の作成。?parent= で親を最初から選んでおける（詳細の「＋ この下に追加」）

export default function NewTermPage({ searchParams }: PageProps<"/terms/new">) {
  return (
    <section className="fade-in pb-20">
      <h1 className="heading-film pt-10 text-5xl">用語を追加</h1>
      <Suspense fallback={<div className="paper-card mx-auto mt-6 h-96 max-w-4xl animate-pulse" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/terms/new">["searchParams"] }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const [parents, characters] = await Promise.all([listTermOptions(user.id), listCharacterPicks(user.id)]);
  const parent =
    typeof sp.parent === "string" && isUuid(sp.parent) && parents.some((p) => p.id === sp.parent)
      ? sp.parent
      : null;
  return (
    <TermForm
      initial={{ name: "", description: "", parentId: parent, characterIds: [] }}
      parents={parents}
      characters={characters}
    />
  );
}
