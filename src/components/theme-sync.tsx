"use client";

import { useEffect } from "react";
import { applyTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

// ログイン中のユーザーのテーマ（DB）を画面と Cookie に合わせる。別の端末で変えた場合もここで揃う。
export function ThemeSync({ theme }: { theme: Theme }) {
  useEffect(() => {
    if (
      document.documentElement.dataset.theme !== theme ||
      !document.cookie.split("; ").includes(`${THEME_COOKIE}=${theme}`)
    ) {
      applyTheme(theme);
    }
  }, [theme]);
  return null;
}
