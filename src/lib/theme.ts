// テーマ（F-12）。<html data-theme="..."> の値で globals.css の色の変数を差し替える。
// 選んだテーマは DB（user_settings.theme）に保存し、表示を待たせないよう Cookie にも写しておく。

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = "artleave-theme";

export const isTheme = (v: unknown): v is Theme =>
  typeof v === "string" && (THEMES as readonly string[]).includes(v);

/** 画面に反映して Cookie にも残す（ブラウザでだけ呼ぶ） */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  // biome-ignore lint/suspicious/noDocumentCookie: 表示前のスクリプトから読めるよう、Cookie に残す
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

/** 最初の描画の前に Cookie のテーマを当てるスクリプト（ちらつき防止） */
export const THEME_BOOT_SCRIPT = `try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);if(m)document.documentElement.dataset.theme=m[1]}catch(e){}`;
