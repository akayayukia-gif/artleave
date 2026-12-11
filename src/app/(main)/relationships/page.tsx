import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { getRelationshipMap } from "@/server/services/relationship-service";
import { listTags } from "@/server/services/tag-service";
import { RelationshipMap } from "./relationship-map";

export const metadata: Metadata = { title: "相関図" };

// SC-50 相関図（Figma「案B／相関図（SC-50）」）

const CHIP =
  "border-2 border-gold bg-paper px-3 py-1 text-xs font-bold text-ink aria-[current=true]:bg-[var(--btn-bg)] aria-[current=true]:text-[var(--btn-text)]";

export default function RelationshipsPage({ searchParams }: PageProps<"/relationships">) {
  return (
    <section className="fade-in pb-20">
      <Suspense
        fallback={
          <>
            <h1 className="heading-film pt-10 text-6xl sm:text-7xl">相関図</h1>
            <div className="paper-card mt-8 h-96 animate-pulse" />
          </>
        }
      >
        <MapView searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function MapView({ searchParams }: { searchParams: PageProps<"/relationships">["searchParams"] }) {
  const sp = await searchParams;
  const tagId = typeof sp.tag === "string" ? sp.tag : undefined;
  const user = await getCurrentUser();
  const [map, { items: tags }] = await Promise.all([
    getRelationshipMap(user.id, { tagId }),
    listTags(user.id),
  ]);
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-2 pt-10">
        <h1 className="heading-film text-6xl sm:text-7xl">相関図</h1>
        <p className="pb-2 text-sm tracking-wide text-muted">写真をつかんで動かし、糸で関係をつなぐ。</p>
      </div>
      {tags.length > 0 && (
        <nav aria-label="タグで絞り込む" className="flex flex-wrap items-center gap-2 pt-5">
          <span className="text-xs font-bold text-muted">タグ：</span>
          <Link href="/relationships" aria-current={!tagId ? "true" : undefined} className={CHIP}>
            すべて
          </Link>
          {tags.map((t) => (
            <Link
              key={t.id}
              href={`/relationships?tag=${t.id}`}
              aria-current={tagId === t.id ? "true" : undefined}
              className={CHIP}
            >
              #{t.name}
            </Link>
          ))}
        </nav>
      )}
      <RelationshipMap key={tagId ?? "all"} initialNodes={map.nodes} initialEdges={map.edges} />
    </>
  );
}
