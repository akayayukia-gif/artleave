// 資料ボードの縮小表示（一覧のカード・本の「参考資料」タブ）。貼ったもの全体が収まるように縮める。

export type PreviewItem = {
  id: string;
  kind: "image" | "note" | "link";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  color: string | null;
  text: string | null;
  title: string | null;
  thumbUrl: string | null;
};

export const NOTE_FILL: Record<string, string> = {
  pink: "#ff8fb8",
  cyan: "#8fe0ff",
  orange: "#ffb85a",
  lime: "#c4ec6c",
  lilac: "#c9b5ff",
};

const PAD = 40;

export function BoardPreview({ items, label }: { items: PreviewItem[]; label: string }) {
  if (items.length === 0) {
    return (
      <div
        role="img"
        aria-label={`${label}（まだ何も貼られていません）`}
        className="board-dots grid aspect-[16/9] place-items-center border border-ink/30 text-xs text-ink-muted"
      >
        まだ何も貼られていません
      </div>
    );
  }
  const minX = Math.min(...items.map((i) => i.x)) - PAD;
  const minY = Math.min(...items.map((i) => i.y)) - PAD;
  const maxX = Math.max(...items.map((i) => i.x + i.width)) + PAD;
  const maxY = Math.max(...items.map((i) => i.y + i.height)) + PAD;
  // 16:9 の枠に収める（はみ出す向きに合わせて広げる）
  let w = maxX - minX;
  let h = maxY - minY;
  if (w / h > 16 / 9) h = (w * 9) / 16;
  else w = (h * 16) / 9;
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  return (
    <div
      role="img"
      aria-label={`${label}：画像${items.filter((i) => i.kind === "image").length}・付箋${items.filter((i) => i.kind === "note").length}・リンク${items.filter((i) => i.kind === "link").length}`}
      className="board-dots relative aspect-[16/9] overflow-hidden border border-ink/30"
    >
      {items.map((i) => (
        <span
          key={i.id}
          className="absolute block overflow-hidden"
          style={{
            left: pct(i.x - minX, w),
            top: pct(i.y - minY, h),
            width: pct(i.width, w),
            height: pct(i.height, h),
            rotate: `${i.rotation}deg`,
            background:
              i.kind === "note" ? (NOTE_FILL[i.color ?? "pink"] ?? NOTE_FILL.pink) : "var(--paper-2)",
            boxShadow: "1px 1px 0 rgb(0 0 0 / 0.35)",
            padding: i.kind === "image" ? "3%" : undefined,
          }}
        >
          {i.kind === "image" && i.thumbUrl && (
            // biome-ignore lint/performance/noImgElement: 小さな見本なので、そのまま出す
            <img src={i.thumbUrl} alt="" loading="lazy" className="h-[82%] w-full object-cover" />
          )}
          {i.kind === "link" && <span className="block h-1/4 w-2/3 bg-ok/60" />}
        </span>
      ))}
    </div>
  );
}

/** 「画像2・付箋3・リンク1」のような件数の説明 */
export function countsLabel(c: { image: number; note: number; link: number }) {
  const parts = [
    c.image ? `画像${c.image}` : "",
    c.note ? `付箋${c.note}` : "",
    c.link ? `リンク${c.link}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join("・") : "まだ空っぽ";
}
