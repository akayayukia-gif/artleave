import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "世界観・用語集" };

// 用語を選んでいないときの右側
export default function TermsIndexPage() {
  return (
    <div className="paper-card relative px-8 py-10 text-center">
      <span className="tape -top-3 left-1/2 -translate-x-1/2 rotate-2" aria-hidden="true" />
      <p className="font-serif text-xl font-bold">世界のことを、ここに綴じる。</p>
      <p className="mt-2 text-sm text-ink-muted">
        国・組織・魔法の仕組み・歴史など、キャラの背景になる言葉を階層にまとめられます。
        <br />
        左のツリーから用語を選ぶか、新しく追加してください。
      </p>
      <Link href="/terms/new" className="btn-primary mt-6">
        ＋ 用語を追加
      </Link>
    </div>
  );
}
