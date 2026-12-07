import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/server/dal";
import { NotFoundError } from "@/server/errors";
import { type FieldDiff, getHistory } from "@/server/services/history-service";
import { ActionBadge, dateTimeLabel, TargetThumb } from "../history-bits";
import { RestoreButton } from "./restore-button";

export const metadata: Metadata = { title: "変更の中身" };

// SC-61 変更差分（Figma「案B／変更差分（SC-61）」）。変わった項目を、左に変更前・右に変更後で並べる。

export default function HistoryPage({ params }: PageProps<"/histories/[id]">) {
  return (
    <section className="fade-in pb-20">
      <Link href="/histories" className="mt-8 inline-block text-sm text-muted hover:text-text">
        ← 変更履歴へ戻る
      </Link>
      <Suspense fallback={<div className="paper-card mt-4 h-64 animate-pulse" />}>
        <Detail params={params} />
      </Suspense>
    </section>
  );
}

async function Detail({ params }: { params: PageProps<"/histories/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const h = await getHistory(user.id, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const kind = h.targetType === "character" ? "キャラ" : "用語";
  const targetHref = h.targetType === "character" ? `/characters/${h.targetId}` : `/terms/${h.targetId}`;
  const changed = h.diff.map((d) => d.label).join("・");
  const confirm =
    h.action === "delete"
      ? `「${h.targetLabel}」を、削除する前の内容で作り直します。イラストの画像は戻りません。戻したことも履歴に残ります。`
      : `${changed || "内容"}を、この変更の前の内容に戻します。戻したことも履歴に残ります。`;

  return (
    <>
      <div className="paper-card relative mt-4 flex flex-wrap items-center gap-5 px-5 py-4 sm:px-7">
        <TargetThumb
          targetType={h.targetType}
          targetId={h.targetId}
          label={h.targetLabel}
          thumbnailUrl={h.thumbnailUrl}
          size={72}
          rotate={-3}
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-ink-muted">
            {kind} ── {dateTimeLabel(h.changedAt)}
          </p>
          <h1 className="mt-1 flex flex-wrap items-center gap-3">
            <span className="font-serif text-3xl font-bold">{h.targetLabel}</span>
            <ActionBadge action={h.action} />
          </h1>
          {h.targetExists && (
            <Link href={targetHref} className="mt-1 inline-block text-xs font-bold text-ok hover:underline">
              今の{kind}を開く ›
            </Link>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          {h.canRestore && (
            <RestoreButton
              id={h.id}
              message={confirm}
              label={h.action === "delete" ? "削除前の内容で作り直す" : "この変更の前に戻す"}
            />
          )}
          {h.restoreNote && <p className="max-w-xs text-right text-xs text-ink-muted">{h.restoreNote}</p>}
        </div>
      </div>

      <div className="paper-card relative mt-10 px-5 pt-6 pb-6 sm:px-7">
        <span className="tape tape-alt -top-3 left-1/2 -translate-x-1/2 rotate-2" aria-hidden="true" />
        <div className="hidden grid-cols-[150px_1fr_1fr] gap-5 border-b-2 border-ink pb-2 text-xs font-bold text-ink-muted md:grid">
          <span />
          <span>{h.action === "create" ? "" : "変更前"}</span>
          <span>{h.action === "delete" ? "" : "変更後"}</span>
        </div>
        {h.diff.length === 0 ? (
          <p className="py-6 text-sm text-ink-muted">表示できる変更はありません（並び順だけの変更など）。</p>
        ) : (
          <dl>
            {h.diff.map((d) => (
              <Row key={d.field} d={d} action={h.action} />
            ))}
          </dl>
        )}
        {h.unchanged.length > 0 && (
          <p className="mt-2 border-t border-ink/15 pt-4 text-xs text-ink-muted">
            変わっていない項目：{h.unchanged.join("・")}
          </p>
        )}
        {h.diff.some((d) => d.segments) && (
          <p className="mt-3 flex gap-5 text-xs">
            <span className="font-bold text-ink-muted">凡例</span>
            <del className="text-danger">消えた文字</del>
            <ins className="font-bold text-[#1a7f4b] underline decoration-2">足された文字</ins>
          </p>
        )}
      </div>
    </>
  );
}

function Row({ d, action }: { d: FieldDiff; action: string }) {
  const empty = <span className="text-ink-muted">（なし）</span>;
  const before = d.segments
    ? d.segments
        .filter((s) => s.type !== "added")
        .map((s, i) =>
          s.type === "removed" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: 差分の断片。並びは変わらない
            <del key={i} className="text-danger">
              {s.text}
            </del>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: 差分の断片。並びは変わらない
            <span key={i}>{s.text}</span>
          ),
        )
    : d.before;
  const after = d.segments
    ? d.segments
        .filter((s) => s.type !== "removed")
        .map((s, i) =>
          s.type === "added" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: 差分の断片。並びは変わらない
            <ins key={i} className="font-bold text-[#1a7f4b] underline decoration-2">
              {s.text}
            </ins>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: 差分の断片。並びは変わらない
            <span key={i}>{s.text}</span>
          ),
        )
    : d.after;
  return (
    <div className="grid gap-2 border-b border-ink/10 py-4 last:border-b-0 md:grid-cols-[150px_1fr_1fr] md:gap-5">
      <dt className="text-sm font-bold">{d.label}</dt>
      {action !== "create" && (
        <dd className="bg-[#f4efe0] p-3 font-serif text-[0.95rem] leading-loose whitespace-pre-wrap">
          <span className="mb-1 block text-[0.65rem] font-bold text-ink-muted md:hidden">変更前</span>
          {d.before === null ? empty : before}
        </dd>
      )}
      {action !== "delete" && (
        <dd className="border-2 border-ink bg-paper-2 p-3 font-serif text-[0.95rem] leading-loose whitespace-pre-wrap md:col-start-3">
          <span className="mb-1 block text-[0.65rem] font-bold text-ink-muted md:hidden">変更後</span>
          {d.after === null ? empty : after}
        </dd>
      )}
    </div>
  );
}
