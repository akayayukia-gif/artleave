"use client";

import { useActionState, useState } from "react";
import { createBoardAction, type NewBoardState } from "./actions";

/** 点線の枠。押すと名前を入れる欄が出る */
export function NewBoardForm() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<NewBoardState, FormData>(createBoardAction, {});
  if (!open && !state.error) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid min-h-40 w-full place-items-center border-2 border-dashed border-current text-lg font-bold text-text opacity-90 transition hover:opacity-100"
      >
        ＋ 新しいボード
      </button>
    );
  }
  return (
    <form action={action} className="paper-card space-y-3 p-5">
      <label htmlFor="board-name" className="text-xs font-bold text-ink-muted">
        ボードの名前
      </label>
      <input
        id="board-name"
        name="name"
        required
        maxLength={100}
        // biome-ignore lint/a11y/noAutofocus: 「新しいボード」を押して開いた入力欄
        autoFocus
        defaultValue={state.name}
        placeholder="例：制服まわり、学校の屋上"
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? "board-name-error" : undefined}
        className="w-full border-2 border-ink bg-paper-2 px-3 py-2 text-ink outline-none focus:border-ok"
      />
      {state.error && (
        <p id="board-name-error" className="text-xs font-medium text-danger">
          {state.error}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "作成中…" : "作る"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-sm text-ink-muted hover:text-ink"
        >
          やめる
        </button>
      </div>
    </form>
  );
}
