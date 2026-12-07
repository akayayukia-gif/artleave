"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BoardPreview, countsLabel, type PreviewItem } from "@/components/board-preview";

// 本の「参考資料」タブ：このキャラに紐づいた資料ボード。押すとボードが開く。

type Summary = {
  id: string;
  name: string;
  counts: { image: number; note: number; link: number };
  characters: { id: string }[];
  preview: PreviewItem[];
};

export function ReferenceBoards({
  characterId,
  characterName,
}: {
  characterId: string;
  characterName: string;
}) {
  const router = useRouter();
  const [boards, setBoards] = useState<Summary[] | null>(null);
  const [others, setOthers] = useState<Summary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/v1/boards?characterId=${characterId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => alive && setBoards(d.items))
      .catch(() => alive && setBoards([]));
    return () => {
      alive = false;
    };
  }, [characterId]);

  const create = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/v1/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: `${characterName}の資料`.slice(0, 100), characterIds: [characterId] }),
    });
    if (!res.ok) {
      setBusy(false);
      setError("ボードを作れませんでした。時間をおいてやり直してください");
      return;
    }
    router.push(`/boards/${(await res.json()).id}`);
  };

  const openPicker = async () => {
    if (others) return setOthers(null);
    const r = await fetch("/api/v1/boards", { cache: "no-store" });
    const all: Summary[] = r.ok ? (await r.json()).items : [];
    setOthers(all.filter((b) => !b.characters.some((c) => c.id === characterId)));
  };

  const link = async (b: Summary) => {
    const res = await fetch(`/api/v1/boards/${b.id}/characters/${characterId}`, { method: "PUT" });
    if (!res.ok) return setError("紐づけられませんでした");
    setBoards((list) => [...(list ?? []), b]);
    setOthers((list) => list?.filter((x) => x.id !== b.id) ?? null);
  };

  if (boards === null) return <span className="block text-sm text-ink-muted">読み込んでいます…</span>;

  return (
    <div className="font-sans">
      <p className="text-xs text-ink-muted">このキャラに紐づいたボード ── 押すとボードが開く</p>
      {boards.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">
          まだありません。資料の写真や付箋をまとめるボードを作れます。
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-4">
          {boards.map((b) => (
            <li key={b.id}>
              <Link
                href={`/boards/${b.id}`}
                className="block border-2 border-ink bg-paper-2 p-2 transition hover:-translate-y-0.5"
              >
                <BoardPreview items={b.preview} label={b.name} />
                <span className="mt-1.5 block truncate font-serif text-sm font-bold">{b.name}</span>
                <span className="block text-[0.7rem] text-ink-muted">{countsLabel(b.counts)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={create} disabled={busy} className="btn-primary">
          ＋ このキャラのボードを作る
        </button>
        <button type="button" onClick={openPicker} aria-expanded={others !== null} className="btn-secondary">
          ほかのボードを紐づける
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
      {others && (
        <ul className="mt-3 space-y-1.5 text-sm">
          {others.length === 0 && <li className="text-xs text-ink-muted">紐づけられるボードはありません</li>}
          {others.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 border-b border-ink/15 pb-1.5">
              <span className="truncate">{b.name}</span>
              <button
                type="button"
                onClick={() => link(b)}
                className="shrink-0 text-xs font-bold text-ok hover:underline"
              >
                紐づける
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
