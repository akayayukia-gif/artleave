"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, FormMessage } from "@/components/form";
import { PortraitPlaceholder } from "@/components/polaroid";
import { saveTerm, type TermFormState } from "./actions";

// SC-31 用語の作成・編集。キャラ作成と同じ「紙の記入用紙」の形。関連キャラは絵で選ぶ。

type Option = { id: string; name: string; depth: number };
type Pick = { id: string; name: string; thumbnailUrl: string | null };

export function TermForm({
  initial,
  parents,
  characters,
}: {
  initial: {
    id?: string;
    name: string;
    description: string;
    parentId: string | null;
    characterIds: string[];
  };
  parents: Option[];
  characters: Pick[];
}) {
  const [state, action, pending] = useActionState<TermFormState, FormData>(saveTerm, {});
  const [selected, setSelected] = useState<string[]>(initial.characterIds);
  const err = (k: string) => state.fieldErrors?.[k];
  const backHref = initial.id
    ? `/terms/${initial.id}`
    : initial.parentId
      ? `/terms/${initial.parentId}`
      : "/terms";

  return (
    <form
      action={action}
      noValidate
      className="paper-card mx-auto mt-6 max-w-4xl rotate-[0.3deg] px-6 pt-7 pb-8 sm:px-10"
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="mb-6 flex justify-between gap-3 text-[0.7rem] tracking-[0.3em] text-ink-muted">
        <span>WORLD FILE</span>
        <span>＊は必須</span>
      </div>
      <div className="space-y-6">
        <FormMessage message={state.message} />
        <div className="grid gap-6 sm:grid-cols-2">
          <Field
            label="用語名＊"
            name="name"
            required
            maxLength={100}
            defaultValue={initial.name}
            errors={err("name")}
          />
          <div className="space-y-1">
            <label htmlFor="parentId" className="block text-xs font-medium text-ink">
              親の用語
            </label>
            <select
              id="parentId"
              name="parentId"
              defaultValue={initial.parentId ?? ""}
              aria-invalid={err("parentId") ? true : undefined}
              className="w-full border-0 border-b-[1.5px] border-ink bg-transparent px-0 py-2 text-base text-ink outline-none focus:border-ok aria-invalid:border-danger"
            >
              <option value="">（一番上の階層）</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {"　".repeat(p.depth)}
                  {p.depth > 0 ? "└ " : ""}
                  {p.name}
                </option>
              ))}
            </select>
            {err("parentId") ? (
              <p className="text-xs font-medium text-danger">{err("parentId")?.[0]}</p>
            ) : (
              <p className="text-xs text-ink-muted">例：「白銀騎士団」の親は「アルディア王国」</p>
            )}
          </div>
        </div>
        <div className="space-y-1">
          <label htmlFor="description" className="block text-xs font-medium text-ink">
            説明
          </label>
          <textarea
            id="description"
            name="description"
            rows={7}
            maxLength={20000}
            defaultValue={initial.description}
            className="w-full resize-y border border-ink/30 bg-transparent p-3 font-serif leading-loose text-ink outline-none focus:border-ok"
          />
        </div>

        <fieldset>
          <legend className="text-xs font-medium text-ink">関連キャラ（絵を押して選ぶ）</legend>
          {characters.length === 0 ? (
            <p className="mt-2 text-sm text-ink-muted">キャラがまだいません</p>
          ) : (
            <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
              {characters.map((c) => {
                const on = selected.includes(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelected((s) => (on ? s.filter((x) => x !== c.id) : [...s, c.id]))}
                      className={`relative block w-full bg-paper-2 p-1 pb-1.5 text-left transition ${on ? "sticker-main -translate-y-0.5" : "sticker-sm opacity-60 hover:opacity-100"}`}
                    >
                      <span className="block aspect-[4/5] overflow-hidden bg-black">
                        {c.thumbnailUrl ? (
                          // biome-ignore lint/performance/noImgElement: ログインが必要な画像APIから読むため
                          <img src={c.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <PortraitPlaceholder seed={c.id} label="" />
                        )}
                      </span>
                      <span className="mt-1 block truncate text-xs font-bold">{c.name}</span>
                      {on && (
                        <span
                          className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full border-2 border-ink bg-[var(--green)] text-xs font-bold text-white"
                          aria-hidden="true"
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {err("characterIds") && (
            <p className="mt-1 text-xs font-medium text-danger">{err("characterIds")?.[0]}</p>
          )}
          {selected.map((id) => (
            <input key={id} type="hidden" name="characterIds" value={id} />
          ))}
        </fieldset>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-end gap-3 border-t border-ink/20 pt-6">
        <Link href={backHref} className="btn-secondary">
          キャンセル
        </Link>
        <button type="submit" disabled={pending} className="btn-primary px-7">
          {pending ? "保存中…" : "保存する"}
        </button>
      </div>
    </form>
  );
}
