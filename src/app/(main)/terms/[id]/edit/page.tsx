import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { NotFoundError } from "@/server/errors";
import { listCharacterPicks } from "@/server/services/character-service";
import { getTerm, listTermOptions } from "@/server/services/term-service";
import { TermForm } from "../../term-form";

export const metadata: Metadata = { title: "用語を編集" };

// SC-31 用語の編集

export default function EditTermPage({ params }: PageProps<"/terms/[id]/edit">) {
  return (
    <section className="fade-in pb-20">
      <h1 className="heading-film pt-10 text-5xl">用語を編集</h1>
      <Suspense fallback={<div className="paper-card mx-auto mt-6 h-96 max-w-4xl animate-pulse" />}>
        <Form params={params} />
      </Suspense>
    </section>
  );
}

async function Form({ params }: { params: PageProps<"/terms/[id]/edit">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const [t, options, characters] = await Promise.all([
    getTerm(user.id, id).catch((e) => {
      if (e instanceof NotFoundError) notFound();
      throw e;
    }),
    listTermOptions(user.id),
    listCharacterPicks(user.id),
  ]);
  // 自分自身と自分の下の階層は、親に選べない
  const blocked = new Set([t.id]);
  let inside = false;
  let baseDepth = 0;
  const parents = options.filter((o) => {
    if (o.id === t.id) {
      inside = true;
      baseDepth = o.depth;
      return false;
    }
    if (inside && o.depth > baseDepth) {
      blocked.add(o.id);
      return false;
    }
    inside = false;
    return true;
  });
  return (
    <TermForm
      initial={{
        id: t.id,
        name: t.name,
        description: t.description ?? "",
        parentId: t.parentId,
        characterIds: t.characters.map((c) => c.id),
      }}
      parents={parents}
      characters={characters}
    />
  );
}
