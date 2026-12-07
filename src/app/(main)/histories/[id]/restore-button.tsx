"use client";

import { useState, useTransition } from "react";
import { restoreAction } from "../actions";

// 「この変更の前に戻す」。押すと確認の吹き出しが出て、「戻す」で確定する

export function RestoreButton({ id, message, label }: { id: string; message: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-secondary">
        ↺ {label}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="戻す前の確認"
          className="absolute top-full right-0 z-20 mt-3 w-[min(340px,80vw)] bg-ink p-4 text-sm text-white shadow-[4px_4px_0_var(--green)]"
        >
          <p className="leading-relaxed">{message}</p>
          {error && (
            <p role="alert" className="mt-2 font-bold text-[#ff9db0]">
              {error}
            </p>
          )}
          <div className="mt-3 flex justify-end gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(async () => setError(await restoreAction(id)))}
              className="bg-[var(--desk)] px-4 py-1.5 font-bold text-ink disabled:opacity-60"
            >
              {pending ? "戻しています…" : "戻す"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="font-bold">
              やめる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
