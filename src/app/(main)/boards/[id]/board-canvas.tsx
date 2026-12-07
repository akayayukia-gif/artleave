"use client";

import Link from "next/link";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { NOTE_FILL } from "@/components/board-preview";
import { deleteBoardAction } from "../actions";

// 資料ボード（SC-16）。画像・付箋・リンクを、パワポのようにつかんで動かし、角を引っぱって大きさを変える。
// 動かしている間は画面の中だけで位置を変え、指を離したときに1回だけ保存する。

type Kind = "image" | "note" | "link";
export type CanvasItem = {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z: number;
  color: string | null;
  text: string | null;
  url: string | null;
  title: string | null;
  thumbUrl: string | null;
  displayUrl: string | null;
};
type Pick = { id: string; name: string; thumbnailUrl: string | null };
type Board = { id: string; name: string; items: CanvasItem[]; characters: Pick[] };

const NOTE_COLORS = ["pink", "cyan", "orange", "lime", "lilac"] as const;
const COLOR_LABEL: Record<string, string> = {
  pink: "ピンク",
  cyan: "水色",
  orange: "オレンジ",
  lime: "黄緑",
  lilac: "うす紫",
};
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5];
/** 写真の白い縁（左右上）と、下のキャプション欄の高さ */
const FRAME = 10;
const CAPTION = 40;

async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers:
      init?.body instanceof FormData
        ? init.headers
        : { "content-type": "application/json", ...init?.headers },
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.error?.details?.[0]?.message;
    throw new Error(detail ?? data?.error?.message ?? "保存できませんでした。時間をおいてやり直してください");
  }
  return data as T;
}

const hostOf = (url: string | null) => {
  try {
    return url ? new URL(url).host : "";
  } catch {
    return url ?? "";
  }
};

export function BoardCanvas({ initial, allCharacters }: { initial: Board; allCharacters: Pick[] }) {
  const [name, setName] = useState(initial.name);
  const [items, setItems] = useState<CanvasItem[]>(initial.items);
  const [characters, setCharacters] = useState<Pick[]>(initial.characters);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [panel, setPanel] = useState<"link" | "characters" | "rename" | "delete" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const boardId = initial.id;

  const sel = items.find((i) => i.id === selected) ?? null;
  const sorted = [...items].sort((a, b) => a.z - b.z);
  const W = Math.max(2400, ...items.map((i) => i.x + i.width + 400));
  const H = Math.max(1400, ...items.map((i) => i.y + i.height + 400));

  const fail = useCallback((e: unknown) => setMessage(e instanceof Error ? e.message : String(e)), []);
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [message]);

  const patchLocal = (id: string, patch: Partial<CanvasItem>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const save = useCallback(
    async (id: string, patch: Record<string, unknown>) => {
      try {
        const updated = await api<CanvasItem>(`/api/v1/board-items/${id}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
        setItems((list) => list.map((i) => (i.id === id ? updated : i)));
      } catch (e) {
        fail(e);
      }
    },
    [fail],
  );

  /** いま見えている範囲の真ん中（ボード上の座標） */
  const viewCenter = () => {
    const el = scrollRef.current;
    if (!el) return { x: 200, y: 200 };
    return {
      x: Math.round((el.scrollLeft + el.clientWidth / 2) / zoom),
      y: Math.round((el.scrollTop + el.clientHeight / 2) / zoom),
    };
  };

  const add = async (body: Record<string, unknown>) => {
    try {
      const item = await api<CanvasItem>(`/api/v1/boards/${boardId}/items`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setItems((list) => [...list, item]);
      setSelected(item.id);
      return item;
    } catch (e) {
      fail(e);
    }
  };

  const addNote = async () => {
    const c = viewCenter();
    const color = NOTE_COLORS[items.filter((i) => i.kind === "note").length % NOTE_COLORS.length];
    const item = await add({
      kind: "note",
      x: Math.max(0, c.x - 100),
      y: Math.max(0, c.y - 90),
      width: 200,
      height: 180,
      rotation: Math.round((Math.random() * 6 - 3) * 10) / 10,
      color,
      text: null,
    });
    if (item) setEditing(item.id);
  };

  const uploadImages = async (files: File[], at?: { x: number; y: number }) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) return;
    const c = at ?? viewCenter();
    const form = new FormData();
    for (const f of images.slice(0, 10)) form.append("file", f);
    form.append("x", String(Math.max(0, Math.round(c.x - 140))));
    form.append("y", String(Math.max(0, Math.round(c.y - 120))));
    setUploading((n) => n + 1);
    try {
      const { items: added } = await api<{ items: CanvasItem[] }>(`/api/v1/boards/${boardId}/images`, {
        method: "POST",
        body: form,
      });
      setItems((list) => [...list, ...added]);
      setSelected(added.at(-1)?.id ?? null);
      if (images.length > 10) setMessage("一度に貼れるのは10枚までです。11枚目からは貼っていません");
    } catch (e) {
      fail(e);
    } finally {
      setUploading((n) => n - 1);
    }
  };

  const remove = async (id: string) => {
    const before = items;
    setItems((list) => list.filter((i) => i.id !== id));
    setSelected(null);
    setEditing(null);
    try {
      await api(`/api/v1/board-items/${id}`, { method: "DELETE" });
    } catch (e) {
      setItems(before);
      fail(e);
    }
  };

  // ---------- 動かす・大きさを変える ----------
  const drag = useRef<{
    id: string;
    mode: "move" | "resize";
    px: number;
    py: number;
    start: CanvasItem;
    moved: boolean;
  } | null>(null);

  const onItemPointerDown = (e: ReactPointerEvent, item: CanvasItem, mode: "move" | "resize") => {
    if (e.button !== 0 || editing === item.id) return;
    const target = e.target as HTMLElement;
    if (mode === "move" && target.closest("a,textarea,input,[data-handle]")) return;
    e.stopPropagation();
    setSelected(item.id);
    if (editing && editing !== item.id) setEditing(null);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: item.id, mode, px: e.clientX, py: e.clientY, start: item, moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.px) / zoom;
    const dy = (e.clientY - d.py) / zoom;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    d.moved = true;
    if (d.mode === "move") {
      patchLocal(d.id, {
        x: Math.max(0, Math.round(d.start.x + dx)),
        y: Math.max(0, Math.round(d.start.y + dy)),
      });
    } else {
      const width = Math.min(4000, Math.max(80, Math.round(d.start.width + dx)));
      let height = Math.min(4000, Math.max(60, Math.round(d.start.height + dy)));
      if (d.start.kind === "image") {
        // 写真は縦横の比率を保つ
        const ratio = (d.start.height - FRAME - CAPTION) / Math.max(1, d.start.width - FRAME * 2);
        height = Math.min(4000, Math.round((width - FRAME * 2) * ratio + FRAME + CAPTION));
      }
      patchLocal(d.id, { width, height });
    }
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    const now = items.find((i) => i.id === d.id);
    if (!now) return;
    void save(d.id, d.mode === "move" ? { x: now.x, y: now.y } : { width: now.width, height: now.height });
  };

  // ---------- キーボード ----------
  const arrowTimer = useRef<number | null>(null);
  const onItemKeyDown = (e: ReactKeyboardEvent, item: CanvasItem) => {
    if (editing === item.id) return;
    const step = e.shiftKey ? 50 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      const x = Math.max(0, item.x + dx);
      const y = Math.max(0, item.y + dy);
      patchLocal(item.id, { x, y });
      if (arrowTimer.current) window.clearTimeout(arrowTimer.current);
      arrowTimer.current = window.setTimeout(() => void save(item.id, { x, y }), 400);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      void remove(item.id);
    } else if (e.key === "Enter") {
      e.preventDefault();
      setEditing(item.id);
    } else if (e.key === "Escape") {
      setSelected(null);
      (e.currentTarget as HTMLElement).blur();
    }
  };

  // 画像をコピーして貼り付けたら、ボードに貼る
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.some((f) => f.type.startsWith("image/"))) {
        e.preventDefault();
        void uploadImages(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const [dragOver, setDragOver] = useState(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const el = scrollRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    void uploadImages([...e.dataTransfer.files], {
      x: (e.clientX - rect.left + el.scrollLeft) / zoom,
      y: (e.clientY - rect.top + el.scrollTop) / zoom,
    });
  };

  const saveCharacters = async (next: Pick[]) => {
    const before = characters;
    setCharacters(next);
    try {
      await api(`/api/v1/boards/${boardId}`, {
        method: "PATCH",
        body: JSON.stringify({ characterIds: next.map((c) => c.id) }),
      });
    } catch (e) {
      setCharacters(before);
      fail(e);
    }
  };

  const zoomIndex = ZOOMS.indexOf(zoom);

  return (
    <div className="fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-6">
        <Link href="/boards" className="text-sm text-muted hover:text-text">
          ← 資料へ戻る
        </Link>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setPanel(panel === "rename" ? null : "rename")}
          >
            名前を変える
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setPanel(panel === "delete" ? null : "delete")}
          >
            ボードを削除
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-1 pt-3 pb-4">
        <h1 className="heading-film text-4xl sm:text-5xl">{name}</h1>
        <p className="pb-1 text-sm text-muted">画像・付箋・リンクを自由に貼る</p>
      </div>

      {panel === "rename" && (
        <RenameForm
          name={name}
          onCancel={() => setPanel(null)}
          onSave={async (n) => {
            try {
              await api(`/api/v1/boards/${boardId}`, { method: "PATCH", body: JSON.stringify({ name: n }) });
              setName(n);
              setPanel(null);
            } catch (e) {
              fail(e);
            }
          }}
        />
      )}
      {panel === "delete" && (
        <div role="alert" className="paper-card mb-4 flex flex-wrap items-center gap-4 px-5 py-4 text-sm">
          <span>
            「{name}」と、貼った{items.length}個をすべて削除します。元に戻せません。
          </span>
          <form action={deleteBoardAction.bind(null, boardId)}>
            <button type="submit" className="bg-danger px-4 py-2 text-sm font-bold text-white">
              本当に削除
            </button>
          </form>
          <button type="button" onClick={() => setPanel(null)} className="text-ink-muted hover:text-ink">
            やめる
          </button>
        </div>
      )}

      <div className="paper-card relative">
        {/* ツールバー */}
        <div
          role="toolbar"
          aria-label="ボードの操作"
          className="absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1 bg-[#121212] p-1.5 text-sm font-bold text-white shadow-[3px_3px_0_rgb(0_0_0/0.3)]"
        >
          <ToolButton onClick={() => fileRef.current?.click()}>＋ 画像</ToolButton>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            hidden
            onChange={(e) => {
              void uploadImages([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
          <ToolButton onClick={addNote}>＋ 付箋</ToolButton>
          <ToolButton onClick={() => setPanel(panel === "link" ? null : "link")} pressed={panel === "link"}>
            ＋ リンク
          </ToolButton>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-white/40" />
          <ToolButton disabled={!sel} onClick={() => sel && save(sel.id, { order: "front" })}>
            手前へ
          </ToolButton>
          <ToolButton disabled={!sel} onClick={() => sel && save(sel.id, { order: "back" })}>
            奥へ
          </ToolButton>
          <ToolButton disabled={!sel} onClick={() => sel && remove(sel.id)}>
            削除
          </ToolButton>
          {sel?.kind === "note" && (
            <fieldset className="ml-1 flex items-center gap-1">
              <legend className="sr-only">付箋の色</legend>
              {NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={COLOR_LABEL[c]}
                  aria-pressed={sel.color === c}
                  onClick={() => {
                    patchLocal(sel.id, { color: c });
                    void save(sel.id, { color: c });
                  }}
                  className="size-5 border-2 border-white/60 aria-pressed:border-white aria-pressed:outline-2 aria-pressed:outline-white"
                  style={{ background: NOTE_FILL[c] }}
                />
              ))}
            </fieldset>
          )}
          {uploading > 0 && (
            <span className="px-2 text-xs font-normal text-white/80">画像を貼っています…</span>
          )}
        </div>
        <div className="absolute top-3 right-3 z-20 flex items-center border-2 border-ink bg-paper-2 text-sm font-bold text-ink">
          <button
            type="button"
            aria-label="縮小"
            disabled={zoomIndex <= 0}
            onClick={() => setZoom(ZOOMS[Math.max(0, zoomIndex - 1)])}
            className="px-2.5 py-1 disabled:opacity-30"
          >
            −
          </button>
          <span className="w-12 text-center tabular-nums" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="拡大"
            disabled={zoomIndex >= ZOOMS.length - 1}
            onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)])}
            className="px-2.5 py-1 disabled:opacity-30"
          >
            ＋
          </button>
        </div>

        {panel === "link" && (
          <LinkForm
            onCancel={() => setPanel(null)}
            onSubmit={async (url, title) => {
              const c = viewCenter();
              const item = await add({
                kind: "link",
                x: Math.max(0, c.x - 140),
                y: Math.max(0, c.y - 55),
                width: 280,
                height: 110,
                rotation: Math.round((Math.random() * 4 - 2) * 10) / 10,
                url,
                title: title || null,
              });
              if (item) setPanel(null);
            }}
          />
        )}

        {/* ボード本体 */}
        <section
          ref={scrollRef}
          aria-label={`${name}のボード`}
          className={`board-dots relative h-[min(72vh,760px)] overflow-auto outline-offset-[-4px] ${dragOver ? "outline-4 outline-dashed outline-ok" : ""}`}
          style={{ backgroundSize: `${28 * zoom}px ${28 * zoom}px` }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.surface) {
              setSelected(null);
              setEditing(null);
            }
          }}
          onDragOver={(e) => {
            if ([...e.dataTransfer.types].includes("Files")) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <div data-surface="1" className="relative" style={{ width: W * zoom, height: H * zoom }}>
            <div
              data-surface="1"
              className="absolute top-0 left-0 origin-top-left"
              style={{ width: W, height: H, transform: `scale(${zoom})` }}
            >
              {sorted.map((item) => (
                <ItemView
                  key={item.id}
                  item={item}
                  selected={selected === item.id}
                  editing={editing === item.id}
                  onPointerDown={onItemPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onKeyDown={onItemKeyDown}
                  onFocus={() => setSelected(item.id)}
                  onEdit={() => setEditing(item.id)}
                  onEndEdit={(patch) => {
                    setEditing(null);
                    if (patch) {
                      patchLocal(item.id, patch);
                      void save(item.id, patch);
                    }
                  }}
                />
              ))}
            </div>
          </div>
          {items.length === 0 && (
            <p className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center text-sm text-ink-muted">
              左上の「＋ 画像」「＋ 付箋」「＋ リンク」から貼れます。
              <br />
              画像はここにドラッグ＆ドロップ、またはコピーして貼り付け（Ctrl+V）でも貼れます。
            </p>
          )}
        </section>

        {/* 紐づいたキャラ */}
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink/80 px-3 py-2.5 text-sm">
          <span className="bg-[#121212] px-2.5 py-1 text-xs font-bold text-white">このボードのキャラ</span>
          {characters.length === 0 && <span className="text-xs text-ink-muted">まだ紐づいていません</span>}
          {characters.map((c) => (
            <span
              key={c.id}
              className="flex items-center gap-1.5 border-[1.5px] border-ink bg-paper-2 py-0.5 pr-1 pl-0.5 text-xs font-bold"
            >
              <Thumb url={c.thumbnailUrl} />
              <Link href={`/characters/${c.id}`} className="hover:underline">
                {c.name}
              </Link>
              <button
                type="button"
                aria-label={`${c.name}の紐づけを外す`}
                onClick={() => saveCharacters(characters.filter((x) => x.id !== c.id))}
                className="px-1 text-ink-muted hover:text-danger"
              >
                ×
              </button>
            </span>
          ))}
          <button
            type="button"
            aria-expanded={panel === "characters"}
            onClick={() => setPanel(panel === "characters" ? null : "characters")}
            className="text-xs font-bold text-ok hover:underline"
          >
            ＋ キャラを紐づける
          </button>
          <span className="ml-auto hidden text-xs text-ink-muted lg:inline">
            ドラッグで移動・右下の角で大きさを変える・ダブルクリックで書き込む・矢印キーでも動かせる
          </span>
        </div>
        {panel === "characters" && (
          <div className="border-t border-ink/30 px-3 pb-3">
            <p className="pt-2 text-xs text-ink-muted">押すと紐づけ／外しを切り替えます</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {allCharacters.length === 0 && <li className="text-xs text-ink-muted">キャラがまだいません</li>}
              {allCharacters.map((c) => {
                const on = characters.some((x) => x.id === c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        saveCharacters(on ? characters.filter((x) => x.id !== c.id) : [...characters, c])
                      }
                      className="flex items-center gap-1.5 border-[1.5px] border-ink py-0.5 pr-2.5 pl-0.5 text-xs font-bold aria-pressed:bg-[#121212] aria-pressed:text-white"
                    >
                      <Thumb url={c.thumbnailUrl} />
                      {c.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
        {message && (
          <span className="block bg-[#121212] px-4 py-2.5 text-sm text-white shadow-lg">{message}</span>
        )}
      </p>
    </div>
  );
}

function ToolButton({
  children,
  onClick,
  disabled,
  pressed,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className="px-3 py-1.5 transition hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent aria-pressed:bg-[#f8d81d] aria-pressed:text-[#121212]"
    >
      {children}
    </button>
  );
}

function Thumb({ url }: { url: string | null }) {
  return url ? (
    // biome-ignore lint/performance/noImgElement: 小さなサムネイル
    <img src={url} alt="" className="size-5 rounded-full object-cover" />
  ) : (
    <span className="size-5 rounded-full bg-ink/20" />
  );
}

function ItemView({
  item,
  selected,
  editing,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onKeyDown,
  onFocus,
  onEdit,
  onEndEdit,
}: {
  item: CanvasItem;
  selected: boolean;
  editing: boolean;
  onPointerDown: (e: ReactPointerEvent, item: CanvasItem, mode: "move" | "resize") => void;
  onPointerMove: (e: ReactPointerEvent) => void;
  onPointerUp: () => void;
  onKeyDown: (e: ReactKeyboardEvent, item: CanvasItem) => void;
  onFocus: () => void;
  onEdit: () => void;
  onEndEdit: (patch?: Partial<CanvasItem>) => void;
}) {
  const label =
    item.kind === "note"
      ? `付箋：${item.text || "（空）"}`
      : item.kind === "link"
        ? `リンク：${item.title || hostOf(item.url)}`
        : `画像${item.text ? `：${item.text}` : ""}`;
  return (
    // biome-ignore lint/a11y/useSemanticElements: 動かせる貼りもの。ボタンにすると中のリンクや入力欄を置けない
    <div
      role="group"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: キーボードでも選んで動かせるようにする
      tabIndex={0}
      aria-label={label}
      aria-roledescription="貼ったもの"
      onPointerDown={(e) => onPointerDown(e, item, "move")}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={(e) => onKeyDown(e, item)}
      onFocus={onFocus}
      onDoubleClick={onEdit}
      className="absolute touch-none select-none outline-none"
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        rotate: `${item.rotation}deg`,
        cursor: editing ? "auto" : "grab",
      }}
    >
      {item.kind === "note" && <NoteBody item={item} editing={editing} onEndEdit={onEndEdit} />}
      {item.kind === "link" && <LinkBody item={item} editing={editing} onEndEdit={onEndEdit} />}
      {item.kind === "image" && <ImageBody item={item} editing={editing} onEndEdit={onEndEdit} />}
      {selected && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 border-2 border-dashed border-[#e0187a]"
          />
          <span
            data-handle
            aria-hidden="true"
            onPointerDown={(e) => onPointerDown(e, item, "resize")}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className="absolute -right-3.5 -bottom-3.5 size-4 cursor-nwse-resize border-2 border-[#e0187a] bg-white"
          />
        </>
      )}
    </div>
  );
}

function EditArea({
  value,
  onDone,
  className,
  maxLength,
  label,
}: {
  value: string;
  onDone: (v: string | null) => void;
  className: string;
  maxLength: number;
  label: string;
}) {
  const [v, setV] = useState(value);
  // ボードの余白を押して書き込みを終えたときは、blur が来ないまま消えるので、消える時にも保存する
  const latest = useRef({ v, done: false });
  latest.current.v = v;
  const finish = (next: string | null) => {
    if (latest.current.done) return;
    latest.current.done = true;
    onDone(next);
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // 開発時の二重実行（すぐ付け直される）では保存しないよう、本当に消えたかを少し待って確かめる
      queueMicrotask(() => {
        if (!mounted.current) finishRef.current(latest.current.v === value ? null : latest.current.v);
      });
    };
  }, [value]);
  return (
    <textarea
      aria-label={label}
      // biome-ignore lint/a11y/noAutofocus: ダブルクリックで書き込みを始めたので、すぐ入力できるようにする
      autoFocus
      value={v}
      maxLength={maxLength}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => finish(v === value ? null : v)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") finish(null);
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) (e.target as HTMLTextAreaElement).blur();
      }}
      className={`block w-full resize-none bg-transparent outline-none ${className}`}
    />
  );
}

function NoteBody({
  item,
  editing,
  onEndEdit,
}: {
  item: CanvasItem;
  editing: boolean;
  onEndEdit: (p?: Partial<CanvasItem>) => void;
}) {
  return (
    <div
      className="h-full overflow-hidden p-4 text-[#121212] shadow-[3px_5px_8px_rgb(0_0_0/0.28)]"
      style={{ background: NOTE_FILL[item.color ?? "pink"] ?? NOTE_FILL.pink }}
    >
      {editing ? (
        <EditArea
          label="付箋に書く"
          value={item.text ?? ""}
          maxLength={2000}
          onDone={(v) => onEndEdit(v === null ? undefined : { text: v.trim() || null })}
          className="h-full text-base leading-relaxed font-bold"
        />
      ) : (
        <p className="text-base leading-relaxed font-bold whitespace-pre-wrap">
          {item.text || <span className="font-normal opacity-50">ダブルクリックで書く</span>}
        </p>
      )}
    </div>
  );
}

function LinkBody({
  item,
  editing,
  onEndEdit,
}: {
  item: CanvasItem;
  editing: boolean;
  onEndEdit: (p?: Partial<CanvasItem>) => void;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden border-2 border-[#121212] bg-[#fffdf5] px-4 py-3 text-[#121212] shadow-[4px_4px_0_#121212]">
      <span className="flex items-center justify-between text-[0.65rem] font-bold tracking-widest text-[#d4116e]">
        LINK
        <a
          href={item.url ?? "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="tracking-normal underline underline-offset-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          開く ↗
        </a>
      </span>
      {editing ? (
        <EditArea
          label="リンクの見出し"
          value={item.title ?? ""}
          maxLength={200}
          onDone={(v) => onEndEdit(v === null ? undefined : { title: v.trim() || null })}
          className="mt-1 flex-1 text-[0.95rem] font-bold"
        />
      ) : (
        <span className="mt-1 line-clamp-2 text-[0.95rem] font-bold">{item.title || hostOf(item.url)}</span>
      )}
      <span className="mt-auto truncate text-xs text-[#666]">{item.url}</span>
    </div>
  );
}

function ImageBody({
  item,
  editing,
  onEndEdit,
}: {
  item: CanvasItem;
  editing: boolean;
  onEndEdit: (p?: Partial<CanvasItem>) => void;
}) {
  return (
    <div
      className="relative h-full bg-[#fffdf5] shadow-[5px_5px_0_#121212] outline-2 outline-[#121212]"
      style={{ padding: `${FRAME}px ${FRAME}px 0` }}
    >
      <span
        aria-hidden="true"
        className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-3 bg-[rgb(255_46_138/0.85)]"
      />
      {item.displayUrl && (
        // biome-ignore lint/performance/noImgElement: 大きさを自由に変えるので、そのまま出す
        <img
          src={item.width > 420 ? item.displayUrl : (item.thumbUrl ?? item.displayUrl)}
          alt={item.text ?? ""}
          draggable={false}
          className="pointer-events-none block w-full object-cover"
          style={{ height: item.height - FRAME - CAPTION }}
        />
      )}
      <div className="flex items-center px-1 text-[#121212]" style={{ height: CAPTION }}>
        {editing ? (
          <EditArea
            label="画像のメモ"
            value={item.text ?? ""}
            maxLength={2000}
            onDone={(v) => onEndEdit(v === null ? undefined : { text: v.trim() || null })}
            className="h-6 text-sm"
          />
        ) : (
          <span className="prose-text truncate text-sm">
            {item.text || <span className="text-xs opacity-40">ダブルクリックでメモ</span>}
          </span>
        )}
      </div>
    </div>
  );
}

function LinkForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (url: string, title: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="absolute top-16 left-3 z-30 w-[min(420px,calc(100%-1.5rem))] space-y-3 border-2 border-ink bg-paper-2 p-4 text-ink shadow-[5px_5px_0_rgb(0_0_0/0.4)]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSubmit(url.trim(), title.trim());
        setBusy(false);
      }}
    >
      <label className="block text-xs font-bold text-ink-muted">
        URL
        <input
          type="url"
          required
          // biome-ignore lint/a11y/noAutofocus: 「＋ リンク」を押して開いた入力欄なので、すぐ入力できるようにする
          autoFocus
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://"
          className="mt-1 w-full border-2 border-ink bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-ok"
        />
      </label>
      <label className="block text-xs font-bold text-ink-muted">
        見出し（任意）
        <input
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例：セーラー襟の描き方メモ"
          className="mt-1 w-full border-2 border-ink bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-ok"
        />
      </label>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="btn-primary">
          貼る
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-ink-muted hover:text-ink">
          やめる
        </button>
      </div>
    </form>
  );
}

function RenameForm({
  name,
  onSave,
  onCancel,
}: {
  name: string;
  onSave: (n: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [v, setV] = useState(name);
  return (
    <form
      className="paper-card mb-4 flex flex-wrap items-center gap-3 px-5 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) void onSave(v.trim());
      }}
    >
      <label htmlFor="rename" className="text-xs font-bold text-ink-muted">
        ボードの名前
      </label>
      <input
        id="rename"
        value={v}
        maxLength={100}
        required
        // biome-ignore lint/a11y/noAutofocus: 「名前を変える」を押して開いた入力欄
        autoFocus
        onChange={(e) => setV(e.target.value)}
        className="min-w-60 flex-1 border-2 border-ink bg-paper-2 px-3 py-2 text-ink outline-none focus:border-ok"
      />
      <button type="submit" className="btn-primary">
        保存する
      </button>
      <button type="button" onClick={onCancel} className="text-sm text-ink-muted hover:text-ink">
        やめる
      </button>
    </form>
  );
}
