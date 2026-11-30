import Link from "next/link";

// 存在しないキャラ・他のユーザーのキャラを開いたとき（API設計書 2.1：他人のデータも「存在しない」として扱う）
export default function CharacterNotFound() {
  return (
    <section className="py-16">
      <div className="paper-card relative mx-auto max-w-md -rotate-1 px-8 py-7 text-center">
        <span className="tape -top-3 left-1/2 -translate-x-1/2 rotate-3" />
        <p className="font-serif text-xl">このページは見つかりませんでした</p>
        <p className="mt-2 text-sm text-ink-muted">削除されたか、URLが間違っている可能性があります。</p>
        <Link href="/" className="mt-5 inline-block bg-ink px-5 py-2.5 text-sm font-bold text-paper">
          図鑑へ戻る
        </Link>
      </div>
    </section>
  );
}
