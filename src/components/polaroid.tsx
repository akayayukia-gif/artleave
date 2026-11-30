// ポラロイド写真（Figma「案A/CharacterCard」）。イラストがまだ無いキャラは、色のグラデーションと人影で仮置きする。

const PALETTES = [
  ["#ff9ccb", "#ffd0e6", "#fff3a8"],
  ["#7fd8f5", "#c3f0ff", "#fff8c9"],
  ["#b9a4ff", "#e2d8ff", "#ffe3f1"],
  ["#7fe3c0", "#c8f7e6", "#fff6b0"],
  ["#ffb36b", "#ffd9b0", "#fff2c2"],
  ["#ff7aa8", "#b9a4ff", "#9fe6ff"],
] as const;

/** 同じキャラにはいつも同じ色が付くよう、IDから色を選ぶ */
function paletteFor(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTES[h % PALETTES.length];
}

export function PortraitPlaceholder({ seed, label }: { seed: string; label: string }) {
  const [a, b, c] = paletteFor(seed);
  const id = `g-${seed.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`;
  return (
    <svg
      viewBox="0 0 200 250"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label}
      className="block h-full w-full"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset=".6" stopColor={b} />
          <stop offset="1" stopColor={c} />
        </linearGradient>
      </defs>
      <rect width="200" height="250" fill={`url(#${id})`} />
      <circle cx="100" cy="104" r="30" fill="#1a160c" opacity=".55" />
      <path d="M40 250 C44 176 74 152 100 152 C126 152 156 176 160 250Z" fill="#1a160c" opacity=".55" />
    </svg>
  );
}

export function Polaroid({
  seed,
  name,
  imageUrl,
  caption,
  children,
}: {
  seed: string;
  name: string;
  imageUrl?: string | null;
  caption?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="bg-paper px-2.5 pt-2.5 text-ink shadow-[0_16px_30px_var(--shadow)]">
      <div className="film-tone aspect-[4/5] overflow-hidden bg-black">
        {imageUrl ? (
          // 認証つきの画像APIから読むため next/image の最適化は使わない
          // biome-ignore lint/performance/noImgElement: 上の理由
          <img src={imageUrl} alt={`${name}のイラスト`} className="h-full w-full object-cover" />
        ) : (
          <PortraitPlaceholder seed={seed} label={`${name}（イラスト未登録）`} />
        )}
      </div>
      <div className="px-1 pt-2.5 pb-3.5">
        <p className="truncate font-serif text-lg font-bold">{name}</p>
        {caption}
      </div>
      {children}
    </div>
  );
}
