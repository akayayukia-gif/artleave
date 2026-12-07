import { PortraitPlaceholder } from "@/components/polaroid";

// 変更履歴の画面で共通に使う小さな部品（サムネイル・操作の札・日時の書式）

export const ACTION_LABEL = { create: "作成", update: "更新", delete: "削除", restore: "復元" } as const;
const ACTION_STYLE = {
  create: "bg-[var(--tab-2)] text-ink",
  update: "bg-[var(--desk)] text-ink",
  delete: "bg-danger text-white",
  restore: "bg-[var(--green)] text-white",
} as const;

export function ActionBadge({ action }: { action: keyof typeof ACTION_LABEL }) {
  return (
    <span
      className={`inline-block border-2 border-ink px-2 py-0.5 text-xs font-bold ${ACTION_STYLE[action]}`}
    >
      {ACTION_LABEL[action]}
    </span>
  );
}

/** キャラは絵（なければ人影）、用語は「用語」の札。絵でどの変更か分かるようにする */
export function TargetThumb({
  targetType,
  targetId,
  label,
  thumbnailUrl,
  size = 56,
  rotate = 0,
}: {
  targetType: "character" | "term";
  targetId: string;
  label: string;
  thumbnailUrl: string | null;
  size?: number;
  rotate?: number;
}) {
  if (targetType === "term") {
    return (
      <span
        className="sticker-sm grid shrink-0 place-items-center bg-[#fff7cc] font-serif font-bold"
        style={{ width: size, height: size * 1.22, rotate: `${rotate}deg`, fontSize: size * 0.28 }}
        aria-hidden="true"
      >
        用語
      </span>
    );
  }
  return (
    <span
      className="sticker-sm block shrink-0 bg-paper-2 p-1 pb-2"
      style={{ width: size, rotate: `${rotate}deg` }}
      aria-hidden="true"
    >
      <span className="block aspect-[4/5] overflow-hidden bg-black">
        {thumbnailUrl ? (
          // biome-ignore lint/performance/noImgElement: ログインが必要な画像APIから読むため
          <img src={thumbnailUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <PortraitPlaceholder seed={targetId} label={label} />
        )}
      </span>
    </span>
  );
}

const TZ = "Asia/Tokyo";
export const dayKey = (d: Date) =>
  new Intl.DateTimeFormat("ja-JP", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
export const dayLabel = (d: Date) =>
  new Intl.DateTimeFormat("ja-JP", { timeZone: TZ, month: "long", day: "numeric", weekday: "short" }).format(
    d,
  );
export const timeLabel = (d: Date) =>
  new Intl.DateTimeFormat("ja-JP", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
export const dateTimeLabel = (d: Date) =>
  new Intl.DateTimeFormat("ja-JP", { timeZone: TZ, dateStyle: "long", timeStyle: "short" }).format(d);
