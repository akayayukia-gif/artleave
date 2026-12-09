"use client";

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from "react";

// カラーパレット編集（SC-14、Figma「案B／カラーパレット編集（SC-14 モーダル）」）。
// 左：キャラのイラストを押して、その場所の色をひろう。右：色の一覧（名前・用途・カラーコード・並び替え・削除）。
// 変更はその場で保存する。

type Color = { id: string; name: string | null; hex: string; usage: string; sortOrder: number };
type Illustration = { id: string; kindLabel: string; thumbUrl: string; displayUrl: string };

const USAGES = [
  ["skin", "肌"],
  ["hair", "髪"],
  ["eye", "瞳"],
  ["costume", "衣装"],
  ["other", "その他"],
] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;

async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json" },
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.details?.[0]?.message ?? data?.error?.message ?? "保存できませんでした");
  }
  return data as T;
}

const toHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

export function PaletteEditor({
  characterId,
  characterName,
  illustrations,
  open,
  onClose,
}: {
  characterId: string;
  characterName: string;
  illustrations: Illustration[];
  open: boolean;
  /** changed：何か変えたか（変えたら呼び出し側で本を読み直す） */
  onClose: (changed: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [colors, setColors] = useState<Color[] | null>(null);
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const changed = useRef(false);
  const base = `/api/v1/characters/${characterId}/palette-colors`;

  const reload = useCallback(async () => {
    try {
      setColors((await api<{ items: Color[] }>(base)).items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [base]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      changed.current = false;
      setError(undefined);
      setColors(null);
      d.showModal();
      void reload();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, reload]);

  const close = () => onClose(changed.current);

  const run = async (fn: () => Promise<void>) => {
    setError(undefined);
    try {
      await fn();
      changed.current = true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      await reload();
    }
  };

  const add = (hex: string, name: string | null = null) =>
    run(async () => {
      const c = await api<Color>(base, {
        method: "POST",
        body: JSON.stringify({ hex, name, usage: "other" }),
      });
      setColors((list) => [...(list ?? []), c]);
      setStatus(`${c.hex} を追加しました`);
      // 追加した色の名前欄へ
      requestAnimationFrame(() => document.getElementById(`palette-name-${c.id}`)?.focus());
    });

  const patch = (id: string, body: Partial<Pick<Color, "hex" | "name" | "usage">>) =>
    run(async () => {
      const c = await api<Color>(`/api/v1/palette-colors/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setColors((list) => list?.map((x) => (x.id === id ? c : x)) ?? null);
    });

  const remove = (id: string) =>
    run(async () => {
      setColors((list) => list?.filter((x) => x.id !== id) ?? null);
      await api(`/api/v1/palette-colors/${id}`, { method: "DELETE" });
      setStatus("色を削除しました");
    });

  const saveOrder = (list: Color[]) =>
    run(async () => {
      const { items } = await api<{ items: Color[] }>(`${base}/order`, {
        method: "PUT",
        body: JSON.stringify({ ids: list.map((c) => c.id) }),
      });
      setColors(items);
    });

  // ---------- 並び替え（ドラッグ・キーボード） ----------
  const [dragId, setDragId] = useState<string | null>(null);
  const move = (id: string, to: number) => {
    if (!colors) return colors;
    const from = colors.findIndex((c) => c.id === id);
    if (from < 0 || to < 0 || to >= colors.length || from === to) return null;
    const next = [...colors];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setColors(next);
    return next;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="palette-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(1040px,calc(100%-24px))] max-w-none overflow-visible bg-transparent p-0 backdrop:bg-black/60"
    >
      <div className="paper-card relative max-h-[calc(100dvh-48px)] overflow-y-auto px-5 pt-7 pb-6 sm:px-10">
        <span className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-3" aria-hidden="true" />
        <p className="text-[0.7rem] tracking-[0.3em] text-ink-muted">PALETTE ── {characterName}</p>
        <h2 id="palette-title" className="heading-film heading-film-ink mt-1 text-3xl text-ink">
          カラーパレット
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="閉じる"
          className="absolute top-5 right-6 text-3xl leading-none text-ink hover:text-[#d4116e]"
        >
          ×
        </button>

        <div className="mt-6 grid gap-8 lg:grid-cols-[400px_minmax(0,1fr)]">
          <Picker illustrations={illustrations} onPick={(hex) => add(hex)} />

          <section aria-labelledby="palette-list-title">
            <h3 id="palette-list-title" className="sr-only">
              色の一覧
            </h3>
            <p className="text-xs text-ink-muted">
              {colors ? `${colors.length}色` : "読み込んでいます…"} ── ≡
              をドラッグ（または↑↓キー）で並び替え。この順で本に載ります
            </p>
            <ul className="mt-2.5 space-y-2.5">
              {colors?.map((c, i) => (
                <li
                  key={c.id}
                  onDragOver={(e) => {
                    if (!dragId || dragId === c.id) return;
                    e.preventDefault();
                    move(dragId, i);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (colors) void saveOrder(colors);
                    setDragId(null);
                  }}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-[1.5px] border-ink bg-paper-2 py-2 pr-3 pl-2 ${dragId === c.id ? "opacity-40" : ""}`}
                >
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      setDragId(c.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => setDragId(null)}
                    onKeyDown={(e) => {
                      const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : null;
                      if (to === null) return;
                      e.preventDefault();
                      const next = move(c.id, to);
                      if (next) {
                        void saveOrder(next);
                        requestAnimationFrame(() =>
                          document.getElementById(`palette-handle-${c.id}`)?.focus(),
                        );
                      }
                    }}
                    id={`palette-handle-${c.id}`}
                    aria-label={`${c.name ?? c.hex}を並び替える（↑↓キー）`}
                    className="cursor-grab px-1 text-lg text-ink-muted"
                  >
                    ≡
                  </button>
                  <label
                    className="relative block size-10 shrink-0 cursor-pointer border-[1.5px] border-ink"
                    style={{ background: c.hex }}
                  >
                    <span className="sr-only">{c.name ?? "この色"}の色を変える</span>
                    <input
                      type="color"
                      value={c.hex.toLowerCase()}
                      onChange={(e) =>
                        setColors(
                          (list) =>
                            list?.map((x) =>
                              x.id === c.id ? { ...x, hex: e.target.value.toUpperCase() } : x,
                            ) ?? null,
                        )
                      }
                      onBlur={(e) => void patch(c.id, { hex: e.target.value })}
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                    />
                  </label>
                  <input
                    id={`palette-name-${c.id}`}
                    aria-label="色の名前"
                    defaultValue={c.name ?? ""}
                    maxLength={50}
                    placeholder="名前（髪、リボン など）"
                    onBlur={(e) => {
                      const v = e.target.value.trim() || null;
                      if (v !== c.name) void patch(c.id, { name: v });
                    }}
                    className="w-36 min-w-0 flex-1 border-0 border-b-[1.5px] border-ink bg-transparent px-1 py-1 text-sm outline-none focus:border-ok"
                  />
                  <fieldset className="flex gap-1">
                    <legend className="sr-only">用途</legend>
                    {USAGES.map(([value, label]) => (
                      <label
                        key={value}
                        className="cursor-pointer border border-ink px-1.5 py-0.5 text-[0.7rem] font-bold has-checked:bg-[#121212] has-checked:text-[#f8d81d] has-focus-visible:outline-2 has-focus-visible:outline-ok"
                      >
                        <input
                          type="radio"
                          name={`usage-${c.id}`}
                          value={value}
                          checked={c.usage === value}
                          onChange={() => void patch(c.id, { usage: value })}
                          className="sr-only"
                        />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <HexInput hex={c.hex} onSave={(hex) => patch(c.id, { hex })} />
                  <button
                    type="button"
                    onClick={() => remove(c.id)}
                    className="ml-auto text-xs font-bold text-[#d4116e] hover:underline"
                    aria-label={`${c.name ?? c.hex}を削除`}
                  >
                    削除
                  </button>
                </li>
              ))}
            </ul>
            {colors?.length === 0 && (
              <p className="mt-3 text-sm text-ink-muted">
                まだ色がありません。左の絵を押すか、下から追加してください。
              </p>
            )}
            <AddColor onAdd={(hex) => add(hex)} />
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-danger">
                {error}
              </p>
            )}
            <p role="status" className="sr-only">
              {status}
            </p>
          </section>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink pt-4">
          <p className="text-xs text-ink-muted">
            変更はその場で保存されます。本の色見本を押すと、カラーコードをコピーできます。
          </p>
          <button type="button" onClick={close} className="btn-primary">
            閉じる
          </button>
        </div>
      </div>
    </dialog>
  );
}

function HexInput({ hex, onSave }: { hex: string; onSave: (hex: string) => void }) {
  const [v, setV] = useState(hex);
  useEffect(() => setV(hex), [hex]);
  const bad = !HEX.test(v);
  return (
    <input
      aria-label="カラーコード"
      aria-invalid={bad || undefined}
      value={v}
      maxLength={7}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (!bad && v.toUpperCase() !== hex) onSave(v);
        else if (bad) setV(hex);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="w-[5.5rem] border-[1.5px] border-ink bg-transparent px-1.5 py-1 font-mono text-xs font-bold uppercase outline-none focus:border-ok aria-invalid:border-danger"
    />
  );
}

function AddColor({ onAdd }: { onAdd: (hex: string) => void }) {
  const [hex, setHex] = useState("#C9D6FF");
  const ok = HEX.test(hex);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onAdd(hex.toUpperCase());
      }}
      className="mt-3 flex flex-wrap items-center gap-3 border-2 border-dashed border-ink px-3 py-2.5"
    >
      <label
        className="relative block size-8 shrink-0 cursor-pointer border-[1.5px] border-ink"
        style={{ background: ok ? hex : "transparent" }}
      >
        <span className="sr-only">追加する色を選ぶ</span>
        <input
          type="color"
          value={ok ? hex.toLowerCase() : "#000000"}
          onChange={(e) => setHex(e.target.value.toUpperCase())}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      <input
        aria-label="追加する色のカラーコード"
        value={hex}
        maxLength={7}
        onChange={(e) => setHex(e.target.value)}
        aria-invalid={!ok || undefined}
        className="w-[5.5rem] border-[1.5px] border-ink bg-transparent px-1.5 py-1 font-mono text-xs font-bold uppercase outline-none focus:border-ok aria-invalid:border-danger"
      />
      <button
        type="submit"
        disabled={!ok}
        className="text-sm font-bold text-ink hover:underline disabled:opacity-40"
      >
        ＋ 色を追加
      </button>
      <span className="text-xs text-ink-muted">カラーピッカー、または #RRGGBB を入力</span>
    </form>
  );
}

/** 左：イラストを押して色をひろう。マウスを動かすと、ルーペでその場所の色を見せる */
function Picker({ illustrations, onPick }: { illustrations: Illustration[]; onPick: (hex: string) => void }) {
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number; hex: string } | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const ill = illustrations[index];

  // 選んだイラストを見えないキャンバスに描いておき、押した場所の色を読む
  const onLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext("2d", { willReadFrequently: true })?.drawImage(img, 0, 0);
    c.dataset.src = img.currentSrc;
    canvas.current = c;
  };

  const colorAt = (e: ReactPointerEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    // 読み込み済みの画像では onLoad が来ないことがあるので、その場で描く
    if (img?.complete && img.naturalWidth > 0 && canvas.current?.dataset.src !== img.currentSrc) onLoad();
    const ctx = canvas.current?.getContext("2d", { willReadFrequently: true });
    if (!img || !ctx || !canvas.current) return null;
    const r = img.getBoundingClientRect();
    const px = Math.floor(((e.clientX - r.left) / r.width) * canvas.current.width);
    const py = Math.floor(((e.clientY - r.top) / r.height) * canvas.current.height);
    // 3×3 の平均にして、線や紙のざらつきで色が跳ねないようにする
    const x0 = Math.max(0, px - 1);
    const y0 = Math.max(0, py - 1);
    const d = ctx.getImageData(x0, y0, 3, 3).data;
    let rr = 0;
    let gg = 0;
    let bb = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10) continue;
      rr += d[i];
      gg += d[i + 1];
      bb += d[i + 2];
      n += 1;
    }
    if (n === 0) return null;
    return { x: e.clientX - r.left, y: e.clientY - r.top, hex: toHex(rr / n, gg / n, bb / n) };
  };

  if (!ill) {
    return (
      <section className="text-sm text-ink-muted">
        <h3 className="text-[0.95rem] font-bold text-ink">絵から色をひろう</h3>
        <p className="mt-2">イラストを登録すると、絵を押して色をひろえます。</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="picker-title">
      <h3 id="picker-title" className="text-[0.95rem] font-bold text-ink">
        絵から色をひろう
      </h3>
      <p className="text-xs text-ink-muted">絵を押すと、その場所の色をパレットに足します</p>
      <div className="relative mt-2.5 grid h-[400px] place-items-center border-2 border-ink bg-paper-2 p-2.5">
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: キーボードでは右のカラーピッカー・カラーコード入力で追加できる */}
        {/* biome-ignore lint/performance/noImgElement: 画素を読むので、そのままの画像を使う */}
        <img
          ref={imgRef}
          key={ill.id}
          src={ill.displayUrl}
          alt={`${ill.kindLabel}（押すと色をひろう）`}
          onLoad={onLoad}
          onPointerMove={(e) => setHover(colorAt(e))}
          onPointerLeave={() => setHover(null)}
          onClick={(e) => {
            const c = colorAt(e as unknown as ReactPointerEvent<HTMLImageElement>);
            if (c) onPick(c.hex);
          }}
          draggable={false}
          className="max-h-full max-w-full cursor-crosshair select-none"
        />
        {hover && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute flex flex-col items-center"
            style={{
              left: (imgRef.current?.offsetLeft ?? 0) + hover.x,
              top: (imgRef.current?.offsetTop ?? 0) + hover.y,
              transform: "translate(-50%, calc(-100% - 14px))",
            }}
          >
            <span
              className="size-16 rounded-full border-4 border-white shadow-[0_3px_8px_rgb(0_0_0/0.45)]"
              style={{ background: hover.hex }}
            />
            <span className="mt-1 bg-[#121212] px-2 py-0.5 font-mono text-[0.7rem] font-bold text-white">
              {hover.hex}　押して追加
            </span>
          </span>
        )}
      </div>
      {illustrations.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {illustrations.map((x, i) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-pressed={i === index}
              aria-label={`${x.kindLabel}から色をひろう`}
              className="size-12 overflow-hidden border border-ink aria-pressed:border-[3px]"
            >
              {/* biome-ignore lint/performance/noImgElement: 小さなサムネイル */}
              <img src={x.thumbUrl} alt="" className="size-full object-cover" />
            </button>
          ))}
          <span className="text-xs text-ink-muted">ほかのイラストに切り替え</span>
        </div>
      )}
    </section>
  );
}
