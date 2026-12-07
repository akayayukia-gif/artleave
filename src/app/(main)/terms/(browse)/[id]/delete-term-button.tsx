"use client";

import { useEffect, useState, useTransition } from "react";
import { removeTerm } from "../../actions";

// 用語の削除。2回押しで確定。下の階層がある用語は消せないので、押せない理由を出す。
// 親（flex-wrap）の中に置き、理由やエラーは次の行に右寄せで出す。

export function DeleteTermButton({
  id,
  parentId,
  hasChildren,
}: {
  id: string;
  parentId: string | null;
  hasChildren: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(t);
  }, [confirming]);

  if (hasChildren) {
    return (
      <>
        <button
          type="button"
          disabled
          aria-describedby="term-delete-reason"
          className="btn-secondary px-5 py-2 opacity-50"
        >
          削除
        </button>
        <span id="term-delete-reason" className="basis-full text-right text-[0.7rem] text-ink-muted">
          下の階層に用語があるため削除できません
        </span>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirming) {
            setConfirming(true);
            return;
          }
          start(async () => setError(await removeTerm(id, parentId)));
        }}
        className={`btn-secondary px-5 py-2 ${confirming ? "bg-danger! text-white!" : "text-danger!"}`}
      >
        {pending ? "削除中…" : confirming ? "本当に削除" : "削除"}
      </button>
      {confirming && (
        <span className="basis-full text-right text-[0.7rem] text-danger">
          関連キャラとの紐づけも外れます
        </span>
      )}
      {error && (
        <span role="alert" className="basis-full text-right text-xs font-medium text-danger">
          {error}
        </span>
      )}
    </>
  );
}
