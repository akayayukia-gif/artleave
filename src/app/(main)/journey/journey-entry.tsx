"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

type Item = {
  id: string;
  date: string;
  dated: boolean;
  drawnOn: string | null;
  note: string | null;
  kindLabel: string;
  thumbUrl: string;
  character: { id: string; name: string };
};

const dateLabel = (d: string) => d.replaceAll("-", ".");

/**
 * 1枚の絵。広い画面では糸の左右（side）に、写真と「意識したこと」のメモを並べる。
 * 狭い画面では糸の右に、写真とメモを縦に並べる。
 */
export function JourneyEntry({ item, side }: { item: Item; side: "left" | "right" }) {
  const left = side === "left";
  return (
    <div className="relative mb-12 grid grid-cols-[32px_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)]">
      {/* 糸の上の点と、絵へ伸びる線 */}
      <span
        aria-hidden="true"
        className="relative z-[1] col-start-1 row-start-1 mt-16 ml-[7px] size-[19px] rounded-full border-2 border-[#121212] bg-[#ff2e88] md:col-start-2 md:mx-auto"
      />
      <span
        aria-hidden="true"
        className={`absolute top-[74px] hidden h-0.5 w-7 bg-text md:block ${left ? "right-1/2 mr-[10px]" : "left-1/2 ml-[10px]"}`}
      />
      <div
        className={`col-start-2 row-start-1 flex flex-col gap-4 pl-3 sm:flex-row sm:items-start md:flex-col md:pl-0 lg:flex-row ${
          left
            ? "md:col-start-1 md:items-end md:pr-2 lg:flex-row-reverse lg:items-start"
            : "md:col-start-3 md:items-start md:pl-2"
        }`}
      >
        <Link
          href={`/characters/${item.character.id}`}
          className={`sticker block w-44 shrink-0 bg-paper-2 p-2.5 pb-2 transition hover:-translate-y-0.5 ${left ? "rotate-2" : "-rotate-2"}`}
          aria-label={`${item.character.name}の${item.kindLabel}（キャラの本をひらく）`}
        >
          {/* biome-ignore lint/performance/noImgElement: 登録した絵のサムネイル */}
          <img src={item.thumbUrl} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover" />
          <span className="mt-1.5 block truncate text-xs font-bold text-ink">{item.character.name}</span>
        </Link>
        <Note item={item} />
      </div>
    </div>
  );
}

function Note({ item }: { item: Item }) {
  const router = useRouter();
  const formId = useId();
  const [editing, setEditing] = useState(false);
  const [drawnOn, setDrawnOn] = useState(item.drawnOn ?? "");
  const [note, setNote] = useState(item.note ?? "");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setError(undefined);
    const res = await fetch(`/api/v1/illustrations/${item.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ drawnOn: drawnOn || null, note: note.trim() || null }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data?.error?.details?.[0]?.message ?? data?.error?.message ?? "保存できませんでした");
      return;
    }
    setEditing(false);
    router.refresh();
  };

  return (
    <div className="w-full min-w-0 flex-1 border-[1.5px] border-[#121212] bg-paper-2 px-4 py-3 text-ink shadow-[4px_4px_0_rgb(0_0_0/0.25)] sm:max-w-[300px] md:w-[260px] md:flex-none lg:w-auto lg:flex-1">
      <p className="flex flex-wrap items-baseline gap-x-2 font-serif text-lg font-bold">
        {dateLabel(item.date)}
        {!item.dated && (
          <span className="font-sans text-[0.65rem] font-normal text-ink-muted">（アップロード日）</span>
        )}
      </p>
      {editing ? (
        <form
          id={formId}
          className="mt-2 space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="block text-[0.7rem] font-bold text-ink-muted">
            描いた日
            <input
              type="date"
              value={drawnOn}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDrawnOn(e.target.value)}
              className="mt-1 block w-full border-[1.5px] border-ink bg-paper px-2 py-1 text-sm text-ink outline-none focus:border-ok"
            />
          </label>
          <label className="block text-[0.7rem] font-bold text-ink-muted">
            意識したこと
            <textarea
              value={note}
              maxLength={2000}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 block w-full resize-y border-[1.5px] border-ink bg-paper px-2 py-1 text-sm text-ink outline-none focus:border-ok"
            />
          </label>
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={saving} className="btn-primary px-3 py-1.5 text-xs">
              {saving ? "保存中…" : "保存する"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setDrawnOn(item.drawnOn ?? "");
                setNote(item.note ?? "");
              }}
              className="text-xs text-ink-muted hover:text-ink"
            >
              やめる
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="mt-1 text-[0.7rem] font-bold tracking-wider text-[#d4116e]">意識したこと</p>
          {item.note ? (
            <p className="prose-text mt-0.5 text-sm leading-relaxed whitespace-pre-wrap">{item.note}</p>
          ) : (
            <p className="mt-0.5 text-sm text-ink-muted">まだ書いていません</p>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-2 text-xs font-bold text-ok hover:underline"
          >
            {item.note || item.dated ? "記録を直す" : "記録を書く"}
          </button>
        </>
      )}
    </div>
  );
}
