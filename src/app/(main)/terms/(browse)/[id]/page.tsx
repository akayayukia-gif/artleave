import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Polaroid } from "@/components/polaroid";
import { getCurrentUser } from "@/server/dal";
import { NotFoundError } from "@/server/errors";
import { getTerm } from "@/server/services/term-service";
import { DeleteTermButton } from "./delete-term-button";

export const metadata: Metadata = { title: "世界観・用語集" };

// SC-30 用語の詳細（右側）。パンくず・説明・下の階層・関連キャラ（ポラロイド）を出す。

const ROTATIONS = [-3, 2, -1.5, 3, -2, 1.5];

export default function TermPage({ params }: PageProps<"/terms/[id]">) {
  return (
    <Suspense fallback={<div className="paper-card h-80 animate-pulse" />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: PageProps<"/terms/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const t = await getTerm(user.id, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });

  return (
    <article className="paper-card fade-in px-6 pt-6 pb-8 sm:px-10">
      <div className="flex flex-wrap items-start gap-3">
        <nav aria-label="パンくず" className="min-w-0 flex-1 pt-2 text-xs text-ink-muted">
          <Link href="/terms" className="hover:underline">
            用語集
          </Link>
          {t.ancestors.map((a) => (
            <span key={a.id}>
              {" › "}
              <Link href={`/terms/${a.id}`} className="hover:underline">
                {a.name}
              </Link>
            </span>
          ))}
          {" › "}
          <span className="text-ink">{t.name}</span>
        </nav>
        <div className="flex max-w-full flex-wrap items-start justify-end gap-3">
          <Link href={`/terms/${t.id}/edit`} className="btn-primary px-5 py-2">
            編集
          </Link>
          <DeleteTermButton id={t.id} parentId={t.parentId} hasChildren={t.children.length > 0} />
        </div>
      </div>

      <h2 className="heading-film heading-film-ink mt-4 font-display font-normal text-4xl text-ink sm:text-5xl">
        {t.name}
      </h2>
      {t.description ? (
        <p className="mt-5 font-serif leading-loose whitespace-pre-wrap">{t.description}</p>
      ) : (
        <p className="mt-5 text-sm text-ink-muted">説明はまだありません。「編集」から書き足せます。</p>
      )}

      <section className="mt-8 border-t-2 border-ink pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-serif font-bold tracking-wider">下の階層の用語</h3>
          <Link href={`/terms/new?parent=${t.id}`} className="text-xs font-bold text-ok hover:underline">
            ＋ この下に追加
          </Link>
        </div>
        {t.children.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">ありません</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {t.children.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/terms/${c.id}`}
                  className="sticker-sm inline-block bg-paper-2 px-2.5 py-0.5 text-sm font-bold hover:-translate-y-px"
                >
                  {c.name} ›
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8 border-t-2 border-ink pt-4">
        <h3 className="font-serif font-bold tracking-wider">関連キャラ</h3>
        {t.characters.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">まだいません。「編集」からキャラを選べます。</p>
        ) : (
          <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-6 gap-y-8">
            {t.characters.map((c, i) => (
              <li key={c.id}>
                <Link
                  href={`/characters/${c.id}`}
                  className="block transition hover:-translate-y-1 hover:rotate-0!"
                  style={{ rotate: `${ROTATIONS[i % ROTATIONS.length]}deg` }}
                >
                  <Polaroid
                    seed={c.id}
                    name={c.name}
                    imageUrl={c.thumbnailUrl}
                    caption={
                      <p className="truncate text-xs text-ink-muted">
                        {[c.species, c.faction].filter(Boolean).join("／") || "　"}
                      </p>
                    }
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
