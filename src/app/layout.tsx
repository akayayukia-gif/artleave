import type { Metadata } from "next";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Artリーブ", template: "%s | Artリーブ" },
  description: "オリジナルキャラクターの設定とイラストをまとめる、自分だけのキャラクター図鑑",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // 標準は黄色のテーマ（light）。選んだテーマは描画の前にスクリプトで当てるので、属性の食い違いは警告しない
    <html lang="ja" data-theme="light" className="h-full" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: 固定の文字列だけを埋め込む */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* 見出しの明朝と本文のゴシック。読み込めない環境では端末のフォントで表示する */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&family=Noto+Serif+JP:wght@400;600;700&display=swap"
        />
      </head>
      <body className="min-h-full font-sans antialiased">{children}</body>
    </html>
  );
}
