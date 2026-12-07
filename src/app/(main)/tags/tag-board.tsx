"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { addTagAction, deleteTagAction, editTagAction, type TagFormState } from "./actions";

// タグの追加フォームと、分類ごとの一覧（行内で編集・削除）

type Tag = { id: string; name: string; category: string | null; characterCount: number };

const NO_CATEGORY = "分類なし";
const TAPES = ["var(--tape)", "var(--tape-2)", "rgb(255 154 31 / 0.9)", "rgb(180 155 255 / 0.9)"];
const ROTATIONS = [-0.8, 0.6, -0.4, 0.5, -0.6];

export function TagBoard({ tags }: { tags: Tag[] }) {
  const [state, action, pending] = useActionState<TagFormState, FormData>(addTagAction, {});
  const categories = [...new Set(tags.map((t) => t.category).filter((c): c is string => Boolean(c)))];
  const groups = [
    ...categories.map((c) => ({ name: c, tags: tags.filter((t) => t.category === c) })),
    { name: NO_CATEGORY, tags: tags.filter((t) => !t.category) },
  ].filter((g) => g.tags.length > 0);

  return (
    <>
      <form
        key={state.savedAt ?? "new"}
        action={action}
        noValidate
        className="paper-card mt-6 flex flex-wrap items-start gap-x-6 gap-y-3 px-6 pt-4 pb-5"
      >
        <div className="min-w-[220px] flex-[2]">
          <label htmlFor="tag-name" className="text-xs font-bold text-ink-muted">
            新しいタグ
          </label>
          <input
            id="tag-name"
            name="name"
            required
            maxLength={51}
            placeholder="#  タグ名（例：主人公）"
            aria-invalid={state.fieldErrors?.name ? true : undefined}
            aria-describedby={state.fieldErrors?.name ? "tag-name-error" : undefined}
            className="mt-1 w-full border-2 border-ink bg-paper-2 px-3 py-2 text-ink outline-none focus:border-ok aria-invalid:border-danger"
          />
          {state.fieldErrors?.name && (
            <p id="tag-name-error" className="mt-1 text-xs font-medium text-danger">
              {state.fieldErrors.name[0]}
            </p>
          )}
        </div>
        <div className="min-w-[180px] flex-1">
          <label htmlFor="tag-category" className="text-xs font-bold text-ink-muted">
            分類（任意）
          </label>
          <input
            id="tag-category"
            name="category"
            maxLength={50}
            list="tag-categories"
            placeholder="種族・陣営・属性 など"
            className="mt-1 w-full border-2 border-ink bg-paper-2 px-3 py-2 text-ink outline-none focus:border-ok"
          />
          {state.fieldErrors?.category && (
            <p className="mt-1 text-xs font-medium text-danger">{state.fieldErrors.category[0]}</p>
          )}
        </div>
        <button type="submit" disabled={pending} className="btn-primary mt-5">
          {pending ? "追加中…" : "＋ 追加する"}
        </button>
        <p className="mt-7 basis-full text-xs text-ink-muted lg:basis-auto">
          同じ名前のタグは作れません。先頭の「#」は付けなくてOK。
        </p>
        <datalist id="tag-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </form>

      {tags.length === 0 ? (
        <div className="paper-card relative mx-auto mt-16 max-w-md -rotate-1 px-8 py-7 text-center">
          <span className="tape -top-3 left-1/2 -translate-x-1/2 rotate-3" />
          <p className="font-serif text-lg">まだタグがありません</p>
          <p className="mt-1 text-sm text-ink-muted">
            「主人公」「騎士団」のように付けておくと、図鑑で絞り込めます。
          </p>
        </div>
      ) : (
        <div className="grid items-start gap-x-10 gap-y-12 pt-12 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g, i) => (
            <section
              key={g.name}
              aria-labelledby={`cat-${i}`}
              className="paper-card relative px-5 pt-5 pb-3"
              style={{ rotate: `${ROTATIONS[i % ROTATIONS.length]}deg` }}
            >
              <span
                className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-2"
                style={{ background: TAPES[i % TAPES.length] }}
                aria-hidden="true"
              />
              <div className="flex items-baseline justify-between border-b-2 border-ink pb-2">
                <h2 id={`cat-${i}`} className="font-serif text-xl font-bold">
                  {g.name}
                </h2>
                <span className="text-xs text-ink-muted">{g.tags.length}個</span>
              </div>
              <ul>
                {g.tags.map((t, k) => (
                  <TagRow key={t.id} tag={t} index={k} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {tags.length > 0 && (
        <p className="pt-10 text-xs text-muted">
          「◯人
          ›」を押すと、そのタグのキャラだけの図鑑が開きます。削除の前に、外れるキャラの人数を確認します。
        </p>
      )}
    </>
  );
}

function TagRow({ tag, index }: { tag: Tag; index: number }) {
  const [mode, setMode] = useState<"view" | "edit" | "confirm">("view");
  const [name, setName] = useState(tag.name);
  const [category, setCategory] = useState(tag.category ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // 確認中の「削除」は、少し待つと元に戻す
  useEffect(() => {
    if (mode !== "confirm") return;
    const t = setTimeout(() => setMode("view"), 4000);
    return () => clearTimeout(t);
  }, [mode]);

  const cancel = () => {
    setName(tag.name);
    setCategory(tag.category ?? "");
    setError(null);
    setMode("view");
  };
  const save = () =>
    start(async () => {
      const message = await editTagAction(tag.id, { name, category });
      setError(message);
      if (!message) setMode("view");
    });

  if (mode === "edit") {
    return (
      <li className="-mx-2 my-1.5 bg-[#fff7cc] px-2 py-2">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          onKeyDown={(e) => e.key === "Escape" && cancel()}
        >
          <input
            aria-label="タグ名"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={51}
            // biome-ignore lint/a11y/noAutofocus: 「編集」を押した直後に入力できるようにする
            autoFocus
            className="w-36 min-w-0 flex-1 border-2 border-ink bg-paper-2 px-2 py-1 text-sm text-ink outline-none focus:border-ok"
          />
          <input
            aria-label="分類"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            maxLength={50}
            list="tag-categories"
            placeholder="分類"
            className="w-24 border-2 border-ink bg-paper-2 px-2 py-1 text-sm text-ink outline-none focus:border-ok"
          />
          <button type="submit" disabled={pending} className="btn-primary px-3 py-1 text-xs tracking-wider">
            {pending ? "保存中…" : "保存"}
          </button>
          <button type="button" onClick={cancel} aria-label="編集をやめる" className="px-1 text-lg font-bold">
            ×
          </button>
        </form>
        {error && (
          <p role="alert" className="mt-1 text-xs font-medium text-danger">
            {error}
          </p>
        )}
      </li>
    );
  }

  return (
    <li
      className={`flex items-center gap-3 border-b border-ink/10 py-2.5 last:border-b-0 ${mode === "confirm" ? "-mx-2 bg-danger/10 px-2" : ""} ${pending ? "opacity-60" : ""}`}
    >
      <span
        className="sticker-sm max-w-[55%] shrink-0 truncate bg-paper-2 px-2.5 py-0.5 text-sm font-bold"
        style={{ rotate: `${[1, -1, 0.5, -0.6][index % 4]}deg` }}
      >
        #{tag.name}
      </span>
      {mode === "confirm" ? (
        <>
          <span className="ml-auto text-right text-xs font-bold text-danger">
            {tag.characterCount > 0
              ? `${tag.characterCount}人のキャラから外れます`
              : "どのキャラにも付いていません"}
          </span>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await deleteTagAction(tag.id);
              })
            }
            className="shrink-0 border-2 border-ink bg-danger px-2 py-1 text-xs font-bold text-white"
          >
            本当に削除
          </button>
          <button type="button" onClick={() => setMode("view")} className="shrink-0 text-xs font-bold">
            やめる
          </button>
        </>
      ) : (
        <>
          {tag.characterCount > 0 ? (
            <Link
              href={`/?tags=${tag.id}`}
              className="ml-auto shrink-0 text-xs font-bold text-ok hover:underline"
              aria-label={`#${tag.name}のキャラ${tag.characterCount}人を図鑑で見る`}
            >
              {tag.characterCount}人 ›
            </Link>
          ) : (
            <span className="ml-auto shrink-0 text-xs text-ink-muted">0人</span>
          )}
          <button
            type="button"
            onClick={() => setMode("edit")}
            className="shrink-0 text-xs font-bold hover:underline"
            aria-label={`#${tag.name}を編集`}
          >
            編集
          </button>
          <button
            type="button"
            onClick={() => setMode("confirm")}
            className="shrink-0 text-xs font-bold text-danger hover:underline"
            aria-label={`#${tag.name}を削除`}
          >
            削除
          </button>
        </>
      )}
    </li>
  );
}
