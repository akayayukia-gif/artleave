"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// 相関図（SC-50、Figma「案B／相関図（SC-50）」）。
// キャラを写真としてボードに留め、関係を色つきの糸でつなぐ。写真はドラッグで動かし、指を離したときに位置を保存する。
// 写真の角の ● から別の写真へドラッグすると、新しい糸を引ける。糸（またはラベル）を押すと右のパネルで編集する。

type Node = {
  id: string;
  name: string;
  thumbnailUrl: string | null;
  position: { x: number; y: number } | null;
};
type Edge = {
  id: string;
  from: string;
  to: string;
  relationType: string;
  label: string;
  isBidirectional: boolean;
  note: string | null;
};
type Placed = Node & { x: number; y: number };

export const TYPES = [
  ["family", "家族", "#14b8aa"],
  ["friend", "友人", "#6fbf2e"],
  ["lover", "恋人", "#ff4f97"],
  ["rival", "ライバル", "#f28a00"],
  ["enemy", "敵", "#d7263d"],
  ["other", "その他", "#8a8a8a"],
] as const;
const COLOR: Record<string, string> = Object.fromEntries(TYPES.map(([k, , c]) => [k, c]));
const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPES.map(([k, l]) => [k, l]));

const W_NODE = 128;
const H_NODE = 158;
const ZOOMS = [0.5, 0.75, 1, 1.25];

type Selection =
  | { kind: "edge"; id: string }
  | { kind: "draft"; from: string; to: string }
  | { kind: "node"; id: string }
  | null;

async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(data?.error?.details?.[0]?.message ?? data?.error?.message ?? "保存できませんでした");
  return data as T;
}

/** 位置のない写真は、楕円の上に並べる（上はツールバーのぶん空ける） */
function circleLayout(nodes: Node[], all = false): Placed[] {
  const targets = all ? nodes : nodes.filter((n) => !n.position);
  const ry = Math.max(200, (targets.length * (H_NODE * 0.62)) / (2 * Math.PI));
  const rx = Math.round(ry * 1.45);
  const cx = rx + W_NODE / 2 + 40;
  const cy = ry + H_NODE / 2 + 36;
  const placed = new Map(
    targets.map((n, i) => {
      const a = (2 * Math.PI * i) / Math.max(1, targets.length) - Math.PI / 2;
      return [
        n.id,
        {
          x: Math.round(cx + rx * Math.cos(a) - W_NODE / 2),
          y: Math.round(cy + ry * Math.sin(a) - H_NODE / 2),
        },
      ];
    }),
  );
  return nodes.map((n) => ({ ...n, ...(placed.get(n.id) ?? n.position ?? { x: 0, y: 0 }) }));
}

export function RelationshipMap({
  initialNodes,
  initialEdges,
}: {
  initialNodes: Node[];
  initialEdges: Edge[];
}) {
  const router = useRouter();
  const [nodes, setNodes] = useState<Placed[]>(() => circleLayout(initialNodes));
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const [selected, setSelected] = useState<Selection>(null);
  const [zoom, setZoom] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const [link, setLink] = useState<{ from: string; x: number; y: number } | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const asideRef = useRef<HTMLElement>(null);

  // スマホでは最初から引いて全体を見せる
  useEffect(() => {
    if (window.innerWidth < 640) setZoom(0.5);
    else if (window.innerWidth < 1024) setZoom(0.75);
  }, []);

  // パネルがボードの下にある幅では、選んだらパネルまで送る
  useEffect(() => {
    if (!selected || window.innerWidth >= 1280) return;
    asideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);

  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(() => setMessage(null), 3500);
    return () => window.clearTimeout(t);
  }, [message]);

  const W = Math.max(1200, ...nodes.map((n) => n.x + W_NODE + 200));
  const H = Math.max(760, ...nodes.map((n) => n.y + H_NODE + 160));

  const savePositions = useCallback(async (list: Placed[]) => {
    try {
      await api("/api/v1/relationship-map/positions", {
        method: "PUT",
        body: JSON.stringify({ positions: list.map((n) => ({ characterId: n.id, x: n.x, y: n.y })) }),
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    }
  }, []);

  /** 画面の座標 → ボードの座標 */
  const toSurface = (clientX: number, clientY: number) => {
    const r = surfaceRef.current?.getBoundingClientRect();
    return r ? { x: (clientX - r.left) / zoom, y: (clientY - r.top) / zoom } : { x: 0, y: 0 };
  };

  // ---------- 写真を動かす ----------
  const drag = useRef<{ id: string; px: number; py: number; x: number; y: number; moved: boolean } | null>(
    null,
  );
  const onNodeDown = (e: ReactPointerEvent, n: Placed) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("[data-handle]")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: n.id, px: e.clientX, py: e.clientY, x: n.x, y: n.y, moved: false };
  };
  const onNodeMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.px) / zoom;
    const dy = (e.clientY - d.py) / zoom;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    d.moved = true;
    setNodes((list) =>
      list.map((n) =>
        n.id === d.id
          ? { ...n, x: Math.max(0, Math.round(d.x + dx)), y: Math.max(0, Math.round(d.y + dy)) }
          : n,
      ),
    );
  };
  const onNodeUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      setSelected({ kind: "node", id: d.id });
      return;
    }
    const n = nodes.find((x) => x.id === d.id);
    if (n) void savePositions([n]);
  };
  const nudge = (n: Placed, dx: number, dy: number) => {
    const moved = { ...n, x: Math.max(0, n.x + dx), y: Math.max(0, n.y + dy) };
    setNodes((list) => list.map((x) => (x.id === n.id ? moved : x)));
    void savePositions([moved]);
  };

  // ---------- 糸を引く ----------
  const onHandleDown = (e: ReactPointerEvent, n: Placed) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setLink({ from: n.id, ...toSurface(e.clientX, e.clientY) });
  };
  const onHandleMove = (e: ReactPointerEvent) => {
    if (link) setLink({ ...link, ...toSurface(e.clientX, e.clientY) });
  };
  // ドラッグで糸を引いたあとの click では、パネルを上書きしない
  const linked = useRef(false);
  const onHandleUp = (e: ReactPointerEvent) => {
    if (!link) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-node-id]");
    const to = el?.dataset.nodeId;
    if (to && to !== link.from) {
      linked.current = true;
      setSelected({ kind: "draft", from: link.from, to });
    }
    setLink(null);
  };

  const arrange = () => {
    const next = circleLayout(nodes, true);
    setNodes(next);
    void savePositions(next);
  };

  // ---------- 糸の形 ----------
  const paths = useMemo(() => {
    const groups = new Map<string, Edge[]>();
    for (const e of edges) {
      const key = [e.from, e.to].sort().join(":");
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    const list = edges.flatMap((e) => {
      const a = byId.get(e.from);
      const b = byId.get(e.to);
      if (!a || !b) return [];
      const group = groups.get([e.from, e.to].sort().join(":")) ?? [e];
      const i = group.indexOf(e);
      const p0 = { x: a.x + W_NODE / 2, y: a.y + H_NODE / 2 };
      const p2 = { x: b.x + W_NODE / 2, y: b.y + H_NODE / 2 };
      const len = Math.hypot(p2.x - p0.x, p2.y - p0.y) || 1;
      // 同じ2人のあいだに糸が何本もあるときは、ふくらみを変えて重ならないようにする
      const sign = e.from < e.to ? 1 : -1;
      const bend = (30 + 46 * (i - (group.length - 1) / 2)) * sign;
      const c = {
        x: (p0.x + p2.x) / 2 + (-(p2.y - p0.y) / len) * bend,
        y: (p0.y + p2.y) / 2 + ((p2.x - p0.x) / len) * bend,
      };
      const trim = (p: { x: number; y: number }) => {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const l = Math.hypot(dx, dy) || 1;
        return { x: p.x + (dx / l) * 84, y: p.y + (dy / l) * 84 };
      };
      const s = trim(p0);
      const t = trim(p2);
      return [
        {
          edge: e,
          d: `M ${s.x} ${s.y} Q ${c.x} ${c.y} ${t.x} ${t.y}`,
          label: { x: (s.x + 2 * c.x + t.x) / 4, y: (s.y + 2 * c.y + t.y) / 4 },
        },
      ];
    });
    // ラベルどうしが重なったら、少しずつ下へずらす
    const taken: { x: number; y: number }[] = [];
    const hit = (l: { x: number; y: number }) =>
      taken.some((q) => Math.abs(q.x - l.x) < 84 && Math.abs(q.y - l.y) < 26);
    for (const p of list) {
      const base = p.label;
      // 0, +28, -28, +56, -56 … の順に空いている場所を探す
      for (let k = 1; k <= 8 && hit(p.label); k++) {
        p.label = { ...base, y: base.y + 28 * Math.ceil(k / 2) * (k % 2 ? 1 : -1) };
      }
      taken.push(p.label);
    }
    return list;
  }, [edges, byId]);

  const zoomIndex = ZOOMS.indexOf(zoom);
  const selEdge = selected?.kind === "edge" ? edges.find((e) => e.id === selected.id) : undefined;

  if (nodes.length === 0) {
    return (
      <div className="paper-card mt-8 max-w-xl px-6 py-8 text-ink">
        <p>まだキャラがいません。</p>
        <p className="mt-2 text-sm text-ink-muted">
          キャラを登録すると、ここに写真が並び、糸で関係をつなげます。
        </p>
        <Link href="/characters/new" className="btn-primary mt-5 inline-block">
          ＋ 新しいキャラ
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <div className="paper-card relative">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink/80 p-2.5">
            <div
              role="toolbar"
              aria-label="相関図の操作"
              className="flex flex-wrap gap-1 bg-[#121212] p-1 text-sm font-bold text-white"
            >
              <button
                type="button"
                onClick={() => setSelected({ kind: "draft", from: "", to: "" })}
                className="px-3 py-1.5 hover:bg-white/15"
              >
                ＋ 関係を追加
              </button>
              <button type="button" onClick={arrange} className="px-3 py-1.5 hover:bg-white/15">
                きれいに並べる
              </button>
            </div>
            <div className="flex items-center border-2 border-ink bg-paper-2 text-sm font-bold text-ink">
              <button
                type="button"
                aria-label="縮小"
                disabled={zoomIndex <= 0}
                onClick={() => setZoom(ZOOMS[zoomIndex - 1])}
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
                onClick={() => setZoom(ZOOMS[zoomIndex + 1])}
                className="px-2.5 py-1 disabled:opacity-30"
              >
                ＋
              </button>
            </div>
          </div>

          <section
            aria-label="相関図のボード"
            className="board-dots relative h-[min(72vh,720px)] overflow-auto"
            style={{ backgroundSize: `${28 * zoom}px ${28 * zoom}px` }}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).dataset.surface) setSelected(null);
            }}
          >
            <div data-surface="1" className="relative" style={{ width: W * zoom, height: H * zoom }}>
              <div
                ref={surfaceRef}
                data-surface="1"
                className="absolute top-0 left-0 origin-top-left"
                style={{ width: W, height: H, transform: `scale(${zoom})` }}
              >
                <svg aria-hidden="true" width={W} height={H} className="absolute inset-0" data-surface="1">
                  <defs>
                    {TYPES.map(([k, , c]) => (
                      <marker
                        key={k}
                        id={`arrow-${k}`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="5"
                        markerHeight="5"
                        orient="auto-start-reverse"
                      >
                        <path d="M0,0 L10,5 L0,10 z" fill={c} />
                      </marker>
                    ))}
                  </defs>
                  {paths.map(({ edge, d }) => {
                    const on = selEdge?.id === edge.id;
                    return (
                      <g key={edge.id}>
                        {/* 押しやすいよう、透明の太い線を重ねる（キーボードでは糸のラベルや一覧から選べる） */}
                        {/* biome-ignore lint/a11y/noStaticElementInteractions: マウス用の当たり判定。キーボードはラベルのボタンで操作する */}
                        <path
                          d={d}
                          stroke="transparent"
                          strokeWidth={18}
                          fill="none"
                          className="pointer-events-auto cursor-pointer"
                          onClick={() => setSelected({ kind: "edge", id: edge.id })}
                        />
                        <path
                          d={d}
                          fill="none"
                          stroke={COLOR[edge.relationType] ?? COLOR.other}
                          strokeWidth={on ? 7 : 4}
                          strokeLinecap="round"
                          strokeDasharray={edge.relationType === "other" ? "8 6" : undefined}
                          markerEnd={`url(#arrow-${COLOR[edge.relationType] ? edge.relationType : "other"})`}
                          markerStart={
                            edge.isBidirectional
                              ? `url(#arrow-${COLOR[edge.relationType] ? edge.relationType : "other"})`
                              : undefined
                          }
                          className="pointer-events-none"
                        />
                      </g>
                    );
                  })}
                  {link &&
                    (() => {
                      const a = byId.get(link.from);
                      return a ? (
                        <line
                          x1={a.x + W_NODE / 2}
                          y1={a.y + H_NODE / 2}
                          x2={link.x}
                          y2={link.y}
                          stroke="#ff2e88"
                          strokeWidth={4}
                          strokeDasharray="6 5"
                        />
                      ) : null;
                    })()}
                </svg>

                {paths.map(({ edge, label }) => {
                  const a = byId.get(edge.from);
                  const b = byId.get(edge.to);
                  const on = selEdge?.id === edge.id;
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => setSelected({ kind: "edge", id: edge.id })}
                      aria-label={`${a?.name}${edge.isBidirectional ? "と" : "から"}${b?.name}${edge.isBidirectional ? "" : "へ"}：${edge.label}（押すと編集）`}
                      aria-pressed={on}
                      className="absolute z-[5] -translate-x-1/2 -translate-y-1/2 border-[2.5px] bg-[#fffdf5] px-2.5 py-0.5 text-xs font-bold whitespace-nowrap text-[#121212]"
                      style={{
                        left: label.x,
                        top: label.y,
                        borderColor: COLOR[edge.relationType] ?? COLOR.other,
                        boxShadow: on ? "3px 3px 0 #ff2e88" : undefined,
                      }}
                    >
                      {edge.isBidirectional ? "⇄ " : "→ "}
                      {edge.label}
                    </button>
                  );
                })}

                {nodes.map((n, i) => {
                  const on = selected?.kind === "node" && selected.id === n.id;
                  return (
                    // biome-ignore lint/a11y/useSemanticElements: 中に別のボタン（糸を引く ●）を置くので、ボタン要素にはしない
                    <div
                      key={n.id}
                      role="button"
                      tabIndex={0}
                      data-node-id={n.id}
                      aria-label={`${n.name}（矢印キーで動かす・Enterで選ぶ）`}
                      onPointerDown={(e) => onNodeDown(e, n)}
                      onPointerMove={onNodeMove}
                      onPointerUp={onNodeUp}
                      onPointerCancel={() => {
                        drag.current = null;
                      }}
                      onKeyDown={(e) => {
                        const step = e.shiftKey ? 50 : 10;
                        const m: Record<string, [number, number]> = {
                          ArrowLeft: [-step, 0],
                          ArrowRight: [step, 0],
                          ArrowUp: [0, -step],
                          ArrowDown: [0, step],
                        };
                        if (m[e.key]) {
                          e.preventDefault();
                          nudge(n, ...m[e.key]);
                        } else if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelected({ kind: "node", id: n.id });
                        }
                      }}
                      className="group absolute z-10 cursor-grab touch-none select-none outline-offset-4 active:cursor-grabbing"
                      style={{ left: n.x, top: n.y, width: W_NODE, height: H_NODE }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -top-2 left-1/2 z-[2] size-4 -translate-x-1/2 rounded-full border-[1.5px] border-[#121212] bg-[#d7263d]"
                      />
                      <span
                        className={`block h-full bg-[#fffdf5] p-2 pb-0 shadow-[4px_4px_0_#121212] outline-2 outline-[#121212] ${on ? "outline-4 outline-[#ff2e88]" : ""}`}
                        style={{ rotate: `${[2, -3, 1.5, -2, 3][i % 5]}deg` }}
                      >
                        {n.thumbnailUrl ? (
                          // biome-ignore lint/performance/noImgElement: キャラのサムネイル
                          <img
                            src={n.thumbnailUrl}
                            alt=""
                            draggable={false}
                            className="pointer-events-none block h-[118px] w-full object-cover"
                          />
                        ) : (
                          <span className="block h-[118px] w-full bg-[#e9e2d0]" />
                        )}
                        <span className="block truncate pt-1.5 text-xs font-bold text-[#121212]">
                          {n.name}
                        </span>
                      </span>
                      <button
                        type="button"
                        data-handle
                        aria-label={`${n.name}から糸を引く（ほかの写真へドラッグ）`}
                        onPointerDown={(e) => onHandleDown(e, n)}
                        onPointerMove={onHandleMove}
                        onPointerUp={onHandleUp}
                        onClick={() => {
                          if (linked.current) {
                            linked.current = false;
                            return;
                          }
                          setSelected({ kind: "draft", from: n.id, to: "" });
                        }}
                        className="absolute -right-2.5 -bottom-2.5 z-[3] size-5 cursor-crosshair touch-none rounded-full border-[3px] border-white bg-[#ff2e88] opacity-70 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
          <p className="border-t-2 border-ink/80 px-3 py-2 text-xs text-ink-muted">
            写真をドラッグで移動 ／ 写真の角の ● から別の写真へドラッグすると糸を引ける ／
            糸やラベル・写真を押すと右で編集
          </p>
        </div>

        {/* 糸の一覧（キーボード・読み上げでも選べるように） */}
        {edges.length > 0 && (
          <details className="mt-4 text-sm text-text">
            <summary className="cursor-pointer font-bold">糸の一覧（{edges.length}本）</summary>
            <ul className="mt-2 flex flex-wrap gap-2">
              {edges.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: "edge", id: e.id })}
                    className="border-2 bg-paper-2 px-2.5 py-1 text-xs font-bold text-ink"
                    style={{ borderColor: COLOR[e.relationType] ?? COLOR.other }}
                  >
                    {byId.get(e.from)?.name} {e.isBidirectional ? "⇄" : "→"} {byId.get(e.to)?.name}：{e.label}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <aside ref={asideRef} className="scroll-mt-4 space-y-6 xl:sticky xl:top-24">
        {selected?.kind === "node" ? (
          <NodePanel
            node={byId.get(selected.id)}
            edges={edges.filter((e) => e.from === selected.id || e.to === selected.id)}
            nameOf={(id) => byId.get(id)?.name ?? ""}
            onPickEdge={(id) => setSelected({ kind: "edge", id })}
            onLink={() => setSelected({ kind: "draft", from: selected.id, to: "" })}
          />
        ) : selected?.kind === "edge" && selEdge ? (
          <EdgeForm
            key={selEdge.id}
            edge={selEdge}
            nodes={nodes}
            onSaved={(e) => {
              setEdges((list) => list.map((x) => (x.id === e.id ? e : x)));
              setMessage("保存しました");
              router.refresh();
            }}
            onDeleted={(id) => {
              setEdges((list) => list.filter((x) => x.id !== id));
              setSelected(null);
              setMessage("糸を切りました");
            }}
            onError={setMessage}
          />
        ) : selected?.kind === "draft" ? (
          <EdgeForm
            key={`draft-${selected.from}-${selected.to}`}
            draft={{ from: selected.from, to: selected.to }}
            nodes={nodes}
            onSaved={(e) => {
              setEdges((list) => [...list, e]);
              setSelected({ kind: "edge", id: e.id });
              setMessage("糸をつなぎました");
            }}
            onCancel={() => setSelected(null)}
            onError={setMessage}
          />
        ) : (
          <div className="paper-card px-5 py-5 text-sm text-ink">
            <p className="font-bold">糸や写真を選ぶと、ここで編集できます。</p>
            <p className="mt-2 text-ink-muted">
              写真の角の ● を、別の写真までドラッグすると新しい糸を引けます。
            </p>
          </div>
        )}
        <Legend />
      </aside>

      <p role="status" aria-live="polite" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
        {message && (
          <span className="block bg-[#121212] px-4 py-2.5 text-sm text-white shadow-lg">{message}</span>
        )}
      </p>
    </div>
  );
}

function Legend() {
  return (
    <div className="paper-card px-5 py-4 text-ink">
      <p className="text-xs font-bold">糸の色</p>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {TYPES.map(([k, l, c]) => (
          <li key={k} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="block h-1 w-7"
              style={
                k === "other"
                  ? { backgroundImage: `repeating-linear-gradient(90deg, ${c} 0 6px, transparent 6px 10px)` }
                  : { background: c }
              }
            />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}

function NodePanel({
  node,
  edges,
  nameOf,
  onPickEdge,
  onLink,
}: {
  node: Placed | undefined;
  edges: Edge[];
  nameOf: (id: string) => string;
  onPickEdge: (id: string) => void;
  onLink: () => void;
}) {
  if (!node) return null;
  return (
    <section aria-labelledby="node-title" className="paper-card px-5 py-5 text-ink">
      <p className="text-[0.7rem] font-bold tracking-widest text-[#d4116e]">CHARACTER</p>
      <h2 id="node-title" className="mt-1 font-serif text-xl font-bold">
        {node.name}
      </h2>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link href={`/characters/${node.id}`} className="btn-primary px-3 py-1.5 text-xs">
          キャラの本をひらく
        </Link>
        <button type="button" onClick={onLink} className="btn-secondary px-3 py-1.5 text-xs">
          ＋ 糸を引く
        </button>
      </div>
      <p className="mt-4 text-xs font-bold text-ink-muted">つながっている糸</p>
      {edges.length === 0 ? (
        <p className="mt-1 text-sm text-ink-muted">まだありません</p>
      ) : (
        <ul className="mt-1.5 space-y-1.5">
          {edges.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => onPickEdge(e.id)}
                className="w-full border-l-4 bg-paper px-2.5 py-1 text-left text-sm hover:underline"
                style={{ borderColor: COLOR[e.relationType] ?? COLOR.other }}
              >
                {nameOf(e.from)} {e.isBidirectional ? "⇄" : "→"} {nameOf(e.to)}：{e.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EdgeForm({
  edge,
  draft,
  nodes,
  onSaved,
  onDeleted,
  onCancel,
  onError,
}: {
  edge?: Edge;
  draft?: { from: string; to: string };
  nodes: Placed[];
  onSaved: (e: Edge) => void;
  onDeleted?: (id: string) => void;
  onCancel?: () => void;
  onError: (m: string) => void;
}) {
  const [from, setFrom] = useState(edge?.from ?? draft?.from ?? "");
  const [to, setTo] = useState(edge?.to ?? draft?.to ?? "");
  const [type, setType] = useState(edge?.relationType ?? "other");
  const [label, setLabel] = useState(edge?.label ?? "");
  const [bi, setBi] = useState(edge?.isBidirectional ?? true);
  const [note, setNote] = useState(edge?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const name = (id: string) => nodes.find((n) => n.id === id)?.name ?? "";

  const submit = async () => {
    setBusy(true);
    try {
      const body = {
        relationType: type,
        label: label.trim() || TYPE_LABEL[type],
        isBidirectional: bi,
        note: note.trim() || null,
      };
      const saved = edge
        ? await api<Edge>(`/api/v1/relationships/${edge.id}`, { method: "PATCH", body: JSON.stringify(body) })
        : await api<Edge>("/api/v1/relationships", {
            method: "POST",
            body: JSON.stringify({ ...body, fromCharacterId: from, toCharacterId: to }),
          });
      onSaved(saved);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!edge) return;
    if (!confirm) return setConfirm(true);
    try {
      await api(`/api/v1/relationships/${edge.id}`, { method: "DELETE" });
      onDeleted?.(edge.id);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  };

  const SELECT =
    "mt-1 w-full border-[1.5px] border-ink bg-paper px-2 py-1.5 text-sm text-ink outline-none focus:border-ok";
  return (
    <form
      aria-labelledby="edge-title"
      className="paper-card space-y-3.5 px-5 py-5 text-ink"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-[0.7rem] font-bold tracking-widest text-[#d4116e]">RELATION</p>
      <h2 id="edge-title" className="font-serif text-xl font-bold">
        {edge ? "関係を編集" : "関係をつなぐ"}
      </h2>
      {edge ? (
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span className="border-[1.5px] border-ink bg-paper px-2 py-0.5">{name(from)}</span>
          <span aria-hidden="true">{bi ? "⇄" : "→"}</span>
          <span className="sr-only">{bi ? "とおたがいに" : "から"}</span>
          <span className="border-[1.5px] border-ink bg-paper px-2 py-0.5">{name(to)}</span>
        </p>
      ) : (
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <label className="text-xs font-bold text-ink-muted">
            から
            <select required value={from} onChange={(e) => setFrom(e.target.value)} className={SELECT}>
              <option value="">選ぶ</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            aria-label="向きを入れ替える"
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
            className="pb-1.5 text-lg"
          >
            ⇄
          </button>
          <label className="text-xs font-bold text-ink-muted">
            へ
            <select required value={to} onChange={(e) => setTo(e.target.value)} className={SELECT}>
              <option value="">選ぶ</option>
              {nodes
                .filter((n) => n.id !== from)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
      )}

      <fieldset>
        <legend className="text-xs font-bold text-ink-muted">種類</legend>
        <div className="mt-1 flex flex-wrap gap-1">
          {TYPES.map(([k, l, c]) => (
            <label
              key={k}
              className="flex cursor-pointer items-center gap-1 border border-ink px-2 py-0.5 text-xs font-bold has-checked:bg-[#121212] has-checked:text-[#f8d81d] has-focus-visible:outline-2 has-focus-visible:outline-ok"
            >
              <input
                type="radio"
                name="relation-type"
                value={k}
                checked={type === k}
                onChange={() => {
                  // ラベルが種類の名前のままなら、一緒に変える
                  if (!label.trim() || Object.values(TYPE_LABEL).includes(label.trim())) setLabel(l);
                  setType(k);
                }}
                className="sr-only"
              />
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: c }} />
              {l}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-xs font-bold text-ink-muted">
        ラベル（糸に出る言葉）
        <input
          value={label}
          maxLength={50}
          placeholder={TYPE_LABEL[type]}
          onChange={(e) => setLabel(e.target.value)}
          className={SELECT}
        />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={bi}
          onChange={(e) => setBi(e.target.checked)}
          className="size-4 accent-[#121212]"
        />
        おたがいに（⇄ 両向きの糸にする）
      </label>

      <label className="block text-xs font-bold text-ink-muted">
        メモ
        <textarea
          value={note}
          maxLength={2000}
          rows={3}
          onChange={(e) => setNote(e.target.value)}
          className={`${SELECT} resize-y`}
        />
      </label>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <button type="submit" disabled={busy || (!edge && (!from || !to))} className="btn-primary">
          {busy ? "保存中…" : edge ? "保存する" : "つなぐ"}
        </button>
        {edge ? (
          <button
            type="button"
            onClick={remove}
            className={`text-xs font-bold ${confirm ? "bg-danger px-2 py-1 text-white" : "text-[#d4116e] hover:underline"}`}
          >
            {confirm ? "本当に切る" : "この糸を切る"}
          </button>
        ) : (
          <button type="button" onClick={onCancel} className="text-xs text-ink-muted hover:text-ink">
            やめる
          </button>
        )}
      </div>
    </form>
  );
}
