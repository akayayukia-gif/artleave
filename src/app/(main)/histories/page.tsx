import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HISTORY_PERIODS, historyListQuerySchema, sinceOf } from "@/schemas/history";
import { getCurrentUser } from "@/server/dal";
import { listHistories } from "@/server/services/history-service";
import { ActionBadge, dayKey, dayLabel, TargetThumb, timeLabel } from "./history-bits";

export const metadata: Metadata = { title: "変更履歴" };

// SC-60 変更履歴一覧（Figma「案B／変更履歴（SC-60）」）。日付ごとの紙に、新しい順で並べる。

const PER_PAGE = 50;
const TYPES = [
  { value: undefined, label: "すべて" },
  { value: "character", label: "キャラ" },
  { value: "term", label: "用語" },
] as const;
const TAPES = ["var(--tape)", "var(--tape-2)"];

type Filter = {
  targetType?: "character" | "term";
  targetId?: string;
  period: keyof typeof HISTORY_PERIODS;
  page: number;
};

function href(f: Filter, change: Partial<Filter>) {
  const n = { ...f, page: 1, ...change };
  const p = new URLSearchParams();
  if (n.targetType) p.set("targetType", n.targetType);
  if (n.targetId) p.set("targetId", n.targetId);
  if (n.period !== "all") p.set("period", n.period);
  if (n.page > 1) p.set("page", String(n.page));
  const qs = p.toString();
  return qs ? `/histories?${qs}` : "/histories";
}

export default function HistoriesPage({ searchParams }: PageProps<"/histories">) {
  return (
    <section className="fade-in pb-20">
      <h1 className="heading-film pt-10 text-6xl sm:text-7xl">変更履歴</h1>
      <p className="pt-3 text-sm text-muted">
        設定がいつ・どう変わったかを、新しい順に。押すと変更前と変更後を見比べられます。
      </p>
      <Suspense fallback={<div className="paper-card mt-10 h-64 animate-pulse" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/histories">["searchParams"] }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const q = historyListQuerySchema.parse({
    targetType: one(sp.targetType),
    targetId: one(sp.targetId),
    period: one(sp.period),
    page: one(sp.page),
    perPage: PER_PAGE,
  });
  const user = await getCurrentUser();
  const data = await listHistories(user.id, { ...q, since: sinceOf(q.period) });
  const f: Filter = { targetType: q.targetType, targetId: q.targetId, period: q.period, page: q.page };
  const pages = Math.max(1, Math.ceil(data.total / PER_PAGE));

  const groups: { key: string; label: string; items: typeof data.items }[] = [];
  for (const it of data.items) {
    const key = dayKey(it.changedAt);
    const g = groups.at(-1);
    if (g?.key === key) g.items.push(it);
    else groups.push({ key, label: dayLabel(it.changedAt), items: [it] });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-6">
        <nav aria-label="種類で絞り込む" className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <Link
              key={t.label}
              href={href(f, { targetType: t.value, targetId: undefined })}
              aria-current={f.targetType === t.value && !f.targetId ? "true" : undefined}
              className="border-2 border-gold bg-paper px-3 py-1 text-xs font-bold text-ink aria-[current=true]:bg-[var(--btn-bg)] aria-[current=true]:text-[var(--btn-text)]"
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <nav aria-label="期間で絞り込む" className="flex flex-wrap gap-2">
          {(Object.keys(HISTORY_PERIODS) as (keyof typeof HISTORY_PERIODS)[]).map((p) => (
            <Link
              key={p}
              href={href(f, { period: p })}
              aria-current={f.period === p ? "true" : undefined}
              className="border-2 border-gold bg-paper px-3 py-1 text-xs font-bold text-ink aria-[current=true]:bg-[var(--btn-bg)] aria-[current=true]:text-[var(--btn-text)]"
            >
              {HISTORY_PERIODS[p]}
            </Link>
          ))}
        </nav>
        {f.targetId && (
          <p className="text-sm">
            {data.items[0]?.targetLabel ?? "このデータ"}の履歴だけを表示中
            <Link href={href(f, { targetId: undefined })} className="ml-2 font-bold text-ok underline">
              解除
            </Link>
          </p>
        )}
      </div>

      {groups.length === 0 ? (
        <div className="paper-card relative mx-auto mt-14 max-w-md -rotate-1 px-8 py-7 text-center">
          <span className="tape -top-3 left-1/2 -translate-x-1/2 rotate-3" />
          <p className="font-serif text-lg">この条件の履歴はありません</p>
          <p className="mt-1 text-sm text-ink-muted">
            キャラや用語を作ったり直したりすると、ここに残ります。
          </p>
        </div>
      ) : (
        <div className="space-y-12 pt-10">
          {groups.map((g, gi) => (
            <section
              key={g.key}
              aria-label={g.label}
              className="paper-card relative px-5 pt-5 pb-2 sm:px-7"
              style={{ rotate: `${gi % 2 ? 0.3 : -0.3}deg` }}
            >
              <span
                className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-2"
                style={{ background: TAPES[gi % 2] }}
                aria-hidden="true"
              />
              <h2 className="border-b-2 border-ink pb-2 font-serif text-xl font-bold">{g.label}</h2>
              <ul>
                {g.items.map((it, i) => (
                  <li key={it.id} className="border-b border-ink/10 last:border-b-0">
                    <Link
                      href={`/histories/${it.id}`}
                      className="group flex items-center gap-3 py-3 hover:bg-ink/5 sm:gap-5"
                    >
                      <span className="w-12 shrink-0 text-sm font-bold text-ink-muted">
                        {timeLabel(it.changedAt)}
                      </span>
                      <TargetThumb
                        targetType={it.targetType}
                        targetId={it.targetId}
                        label={it.targetLabel}
                        thumbnailUrl={it.thumbnailUrl}
                        size={48}
                        rotate={[-3, 2, -2][i % 3]}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.7rem] font-bold text-ink-muted">
                          {it.targetType === "character" ? "キャラ" : "用語"}
                        </span>
                        <span className="block truncate font-serif text-lg font-bold">{it.targetLabel}</span>
                      </span>
                      <ActionBadge action={it.action} />
                      <span className="hidden min-w-0 flex-1 truncate text-sm md:block">
                        {it.changedFields.join("・")}
                      </span>
                      <span className="hidden shrink-0 text-xs font-bold text-ok group-hover:underline sm:block">
                        {it.action === "delete" ? "削除前の内容を見る ›" : "変更を見る ›"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="flex justify-center gap-6 pt-12 text-sm" aria-label="ページ">
          {f.page > 1 ? (
            <Link href={href(f, { page: f.page - 1 })} className="font-bold hover:underline">
              ‹ 新しい履歴
            </Link>
          ) : (
            <span className="text-muted/50">‹ 新しい履歴</span>
          )}
          <span className="text-muted">
            {f.page} / {pages}
          </span>
          {f.page < pages ? (
            <Link href={href(f, { page: f.page + 1 })} className="font-bold hover:underline">
              古い履歴 ›
            </Link>
          ) : (
            <span className="text-muted/50">古い履歴 ›</span>
          )}
        </nav>
      )}
    </>
  );
}
