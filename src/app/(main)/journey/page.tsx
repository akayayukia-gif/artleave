import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { listCharacterPicks } from "@/server/services/character-service";
import { type JourneyItem, listJourney } from "@/server/services/journey-service";
import { JourneyEntry } from "./journey-entry";

export const metadata: Metadata = { title: "絵の軌跡" };

// SC-40 絵の軌跡（Figma「案B／絵の軌跡（SC-40）」）。
// 全キャラの絵を描いた順に、真ん中の糸の左右へ交互に貼る。年が変わるところに札を立てる。
// 狭い画面では糸を左端に寄せ、1列に並べる。

type Filter = { order: "asc" | "desc"; character?: string };

function href(f: Filter, change: Partial<Filter>) {
  const n = { ...f, ...change };
  const p = new URLSearchParams();
  if (n.order === "desc") p.set("order", "desc");
  if (n.character) p.set("character", n.character);
  const qs = p.toString();
  return qs ? `/journey?${qs}` : "/journey";
}

const CHIP =
  "border-2 border-gold bg-paper px-3 py-1 text-xs font-bold text-ink aria-[current=true]:bg-[var(--btn-bg)] aria-[current=true]:text-[var(--btn-text)]";

export default function JourneyPage({ searchParams }: PageProps<"/journey">) {
  return (
    <section className="fade-in pb-24">
      <h1 className="heading-film pt-10 text-6xl sm:text-7xl">軌跡</h1>
      <Suspense fallback={<div className="paper-card mt-10 h-64 animate-pulse" />}>
        <Journey searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Journey({ searchParams }: { searchParams: PageProps<"/journey">["searchParams"] }) {
  const sp = await searchParams;
  const f: Filter = {
    order: sp.order === "desc" ? "desc" : "asc",
    character: typeof sp.character === "string" ? sp.character : undefined,
  };
  const user = await getCurrentUser();
  const [items, characters] = await Promise.all([
    listJourney(user.id, { order: f.order, characterId: f.character }),
    listCharacterPicks(user.id),
  ]);
  const noted = items.filter((i) => i.note).length;

  return (
    <>
      <p className="pt-3 text-sm text-muted">
        {items.length}枚の絵 ── 描いた順に、そのとき意識したことと一緒に。
        {items.length > 0 && `（意識したことを書いた絵：${noted}枚）`}
      </p>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-6">
        <nav aria-label="並び順" className="flex flex-wrap gap-2">
          {(
            [
              ["asc", "古い順"],
              ["desc", "新しい順"],
            ] as const
          ).map(([v, label]) => (
            <Link
              key={v}
              href={href(f, { order: v })}
              aria-current={f.order === v ? "true" : undefined}
              className={CHIP}
            >
              {label}
            </Link>
          ))}
        </nav>
        {characters.length > 1 && (
          <nav aria-label="キャラで絞り込む" className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-muted">キャラ：</span>
            <Link
              href={href(f, { character: undefined })}
              aria-current={!f.character ? "true" : undefined}
              className={CHIP}
            >
              すべて
            </Link>
            {characters.map((c) => (
              <Link
                key={c.id}
                href={href(f, { character: c.id })}
                aria-current={f.character === c.id ? "true" : undefined}
                className={CHIP}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {items.length === 0 ? (
        <div className="paper-card mt-10 max-w-xl px-6 py-8">
          <p className="text-ink">まだ絵がありません。</p>
          <p className="mt-2 text-sm text-ink-muted">
            キャラの本の「イラスト管理」から絵を登録すると、ここに描いた順で並びます。
          </p>
          <Link href="/" className="btn-primary mt-5 inline-block">
            図鑑へ
          </Link>
        </div>
      ) : (
        <Timeline items={items} />
      )}
    </>
  );
}

function Timeline({ items }: { items: JourneyItem[] }) {
  let lastYear = "";
  return (
    <ol className="relative mt-12" aria-label="描いた順の絵">
      {/* 時間の糸：狭い画面では左端、広い画面では真ん中 */}
      <span
        aria-hidden="true"
        className="absolute top-0 bottom-0 left-[15px] w-[3px] bg-text md:left-1/2 md:-ml-[1.5px]"
      />
      {items.map((item, i) => {
        const year = item.date.slice(0, 4);
        const showYear = year !== lastYear;
        lastYear = year;
        return (
          <li key={item.id} className="relative">
            {showYear && (
              <h2 className="relative z-[1] mb-6 flex md:justify-center">
                <span className="ml-0 bg-[#121212] px-4 py-1 font-serif text-2xl font-bold text-[#f8d81d] md:ml-0">
                  {year}
                </span>
              </h2>
            )}
            <JourneyEntry item={item} side={i % 2 === 0 ? "left" : "right"} />
          </li>
        );
      })}
    </ol>
  );
}
