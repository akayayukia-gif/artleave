"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type DragEvent, useMemo, useState, useTransition } from "react";
import type { TermNode } from "@/server/services/term-service";
import { moveTerm } from "../actions";

// 用語のツリー（SC-30 左側）。開閉・絞り込み・ドラッグで親子と順番を変えられる。
// ドラッグできない環境では、用語の編集画面で親を選び直せる。

type Pos = "before" | "after" | "inside";
type Info = { node: TermNode; parentId: string | null; index: number };

function index(tree: TermNode[]) {
  const map = new Map<string, Info>();
  const walk = (list: TermNode[], parentId: string | null) => {
    list.forEach((node, i) => {
      map.set(node.id, { node, parentId, index: i });
      walk(node.children, node.id);
    });
  };
  walk(tree, null);
  return map;
}

export function TermTree({ tree, total }: { tree: TermNode[]; total: number }) {
  const pathname = usePathname();
  const selectedId = pathname.match(/^\/terms\/([0-9a-f-]{36})/)?.[1] ?? null;
  const info = useMemo(() => index(tree), [tree]);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [hint, setHint] = useState<{ id: string; pos: Pos } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // 選んでいる用語の祖先は必ず開く
  const openPath = useMemo(() => {
    const s = new Set<string>();
    for (let p = selectedId ? info.get(selectedId)?.parentId : null; p; p = info.get(p)?.parentId ?? null)
      s.add(p);
    return s;
  }, [selectedId, info]);

  // 絞り込み：名前が合う用語と、その祖先だけを残す
  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!q) return null;
    const keep = new Set<string>();
    for (const [id, it] of info) {
      if (it.node.name.toLowerCase().includes(q)) {
        for (let p: string | null = id; p; p = info.get(p)?.parentId ?? null) keep.add(p);
      }
    }
    return keep;
  }, [q, info]);

  const isDescendant = (id: string, maybeAncestor: string) => {
    for (let p: string | null = id; p; p = info.get(p)?.parentId ?? null)
      if (p === maybeAncestor) return true;
    return false;
  };

  function onOver(e: DragEvent<HTMLDivElement>, id: string) {
    if (!drag || isDescendant(id, drag)) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    setHint({ id, pos: y < 0.28 ? "before" : y > 0.72 ? "after" : "inside" });
  }

  function onDrop(e: DragEvent, id: string) {
    e.preventDefault();
    const h = hint;
    setHint(null);
    setDrag(null);
    if (!drag || !h || h.id !== id || isDescendant(id, drag)) return;
    const target = info.get(id);
    const moving = info.get(drag);
    if (!target || !moving) return;
    let parentId: string | null;
    let position: number;
    if (h.pos === "inside") {
      parentId = id;
      position = target.node.children.filter((c) => c.id !== drag).length;
      setClosed((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    } else {
      parentId = target.parentId;
      // 動かす用語を除いた並びでの位置
      const sameParentBefore = moving.parentId === target.parentId && moving.index < target.index;
      position = target.index - (sameParentBefore ? 1 : 0) + (h.pos === "after" ? 1 : 0);
    }
    if (parentId === moving.parentId && position === moving.index) return;
    start(async () => setError(await moveTerm(drag, parentId, position)));
  }

  function renderList(list: TermNode[], depth: number) {
    return (
      <ul className={depth === 0 ? "" : "ml-4 border-l border-dashed border-ink/30 pl-2"}>
        {list
          .filter((n) => !visible || visible.has(n.id))
          .map((n) => {
            const open = Boolean(visible) || openPath.has(n.id) || !closed.has(n.id);
            const selected = n.id === selectedId;
            const h = hint?.id === n.id ? hint.pos : null;
            return (
              <li key={n.id}>
                {/* biome-ignore lint/a11y/noStaticElementInteractions: ドラッグの受け口。並べ替えは編集画面の「親の用語」でも行える */}
                <div
                  draggable
                  onDragStart={(e) => {
                    setDrag(n.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDrag(null);
                    setHint(null);
                  }}
                  onDragOver={(e) => onOver(e, n.id)}
                  onDragLeave={() => setHint((x) => (x?.id === n.id ? null : x))}
                  onDrop={(e) => onDrop(e, n.id)}
                  className={`group relative flex items-center gap-1 py-0.5 ${drag === n.id ? "opacity-40" : ""} ${h === "inside" ? "outline-2 outline-dashed outline-ok" : ""}`}
                >
                  {h === "before" && (
                    <span className="absolute -top-px right-0 left-0 h-[3px] bg-ok" aria-hidden="true" />
                  )}
                  {h === "after" && (
                    <span className="absolute right-0 -bottom-px left-0 h-[3px] bg-ok" aria-hidden="true" />
                  )}
                  {n.children.length > 0 ? (
                    <button
                      type="button"
                      aria-label={open ? `${n.name}を閉じる` : `${n.name}を開く`}
                      aria-expanded={open}
                      onClick={() =>
                        setClosed((s) => {
                          const x = new Set(s);
                          if (x.has(n.id)) x.delete(n.id);
                          else x.add(n.id);
                          return x;
                        })
                      }
                      className="w-5 shrink-0 text-xs text-ink-muted"
                    >
                      {open ? "▾" : "▸"}
                    </button>
                  ) : (
                    <span className="w-5 shrink-0 text-center text-xs text-ink-muted" aria-hidden="true">
                      ・
                    </span>
                  )}
                  <Link
                    href={`/terms/${n.id}`}
                    aria-current={selected ? "page" : undefined}
                    className="min-w-0 flex-1 truncate px-2 py-1 text-sm text-ink hover:bg-ink/5 aria-[current=page]:bg-ink aria-[current=page]:font-bold aria-[current=page]:text-[var(--btn-text)]"
                  >
                    {n.name}
                  </Link>
                  {n.characterCount > 0 && (
                    <span
                      className="shrink-0 text-[0.7rem] text-ink-muted"
                      title={`関連キャラ ${n.characterCount}人`}
                    >
                      {n.characterCount}人
                    </span>
                  )}
                  <span
                    className="shrink-0 cursor-grab px-1 text-ink-muted opacity-0 group-hover:opacity-100"
                    aria-hidden="true"
                  >
                    ⠿
                  </span>
                </div>
                {n.children.length > 0 && open && renderList(n.children, depth + 1)}
              </li>
            );
          })}
      </ul>
    );
  }

  return (
    <nav aria-label="用語のツリー" className={`paper-card px-4 pt-4 pb-5 ${pending ? "opacity-70" : ""}`}>
      <p className="mb-2 text-xs text-ink-muted">{total}語 ── ドラッグで親子や順番を変えられます</p>
      {total > 0 && (
        <input
          type="search"
          aria-label="用語を絞り込む"
          placeholder="用語を絞り込む"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mb-3 w-full border-2 border-ink bg-paper-2 px-3 py-1.5 text-sm text-ink outline-none focus:border-ok"
        />
      )}
      {error && (
        <p role="alert" className="mb-2 text-xs font-medium text-danger">
          {error}
        </p>
      )}
      {total === 0 ? (
        <p className="py-6 text-center text-sm text-ink-muted">まだ用語がありません</p>
      ) : visible && visible.size === 0 ? (
        <p className="py-4 text-center text-sm text-ink-muted">「{query}」に合う用語はありません</p>
      ) : (
        renderList(tree, 0)
      )}
      {/* 一番上の階層の末尾へ動かすための受け口 */}
      {drag && info.get(drag)?.parentId && (
        // biome-ignore lint/a11y/noStaticElementInteractions: ドラッグの受け口
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const id = drag;
            setDrag(null);
            start(async () => setError(await moveTerm(id, null, tree.length)));
          }}
          className="mt-3 border-2 border-dashed border-ink/40 py-2 text-center text-xs text-ink-muted"
        >
          ここに落とすと一番上の階層へ
        </div>
      )}
    </nav>
  );
}
