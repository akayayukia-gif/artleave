"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Field, FormMessage } from "@/components/form";
import { IllustrationManager } from "@/components/illustration-manager";
import { PortraitPlaceholder } from "@/components/polaroid";
import { addTag, type CharacterFormState, removeCharacter, saveCharacter } from "./actions";

// SC-12 キャラクター作成・編集（Figma 案A／キャラ作成・編集）。左に写真、右に「CHARACTER FILE」の記入用紙。

export type CharacterFormValues = {
  id?: string;
  no: number;
  name: string;
  nameKana: string;
  age: string;
  species: string;
  faction: string;
  personality: string;
  profile: string;
  tagIds: string[];
  /** メインイラストの表示用URL（無ければ仮の人影を出す） */
  mainImageUrl?: string | null;
};

type Tag = { id: string; name: string };

export function CharacterForm({
  initial,
  tags: initialTags,
  suggestions,
}: {
  initial: CharacterFormValues;
  tags: Tag[];
  suggestions: { species: string[]; factions: string[] };
}) {
  const [state, action, pending] = useActionState<CharacterFormState, FormData>(saveCharacter, {});
  const [name, setName] = useState(initial.name);
  const [tags, setTags] = useState(initialTags);
  const [selected, setSelected] = useState<string[]>(initial.tagIds);
  const editing = Boolean(initial.id);
  const err = (k: string) => state.fieldErrors?.[k];
  const backHref = editing ? `/characters/${initial.id}` : "/";
  const [managing, setManaging] = useState(false);
  const router = useRouter();

  return (
    <div className="grid items-start gap-10 py-6 pb-20 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col gap-5 lg:sticky lg:top-24">
        <div className="relative w-full max-w-[300px] sticker -rotate-2 bg-paper p-3 pb-12">
          <span className="hung-clip" />
          <div className="film-tone aspect-[4/5] overflow-hidden">
            {initial.mainImageUrl ? (
              // biome-ignore lint/performance/noImgElement: ログインが必要な画像APIから読むため
              <img
                src={initial.mainImageUrl}
                alt={`${name}のイラスト`}
                className="h-full w-full object-cover"
              />
            ) : (
              <PortraitPlaceholder seed={initial.id ?? "new"} label="イラスト未登録" />
            )}
          </div>
          <p className="absolute bottom-3 left-4 max-w-[85%] truncate font-serif text-lg font-bold text-ink">
            {name || "名前未入力"}
          </p>
        </div>
        {initial.id ? (
          <>
            <button
              type="button"
              onClick={() => setManaging(true)}
              className="max-w-[300px] border-[2.5px] border-dashed border-gold px-4 py-3 text-center text-sm font-bold text-gold transition hover:bg-paper/60"
            >
              ＋ イラストを追加・管理
              <span className="mt-0.5 block text-xs font-normal">
                ドラッグ＆ドロップ、またはクリックで選択
              </span>
            </button>
            <IllustrationManager
              characterId={initial.id}
              characterName={name || initial.name}
              open={managing}
              onClose={(changed) => {
                setManaging(false);
                if (changed) router.refresh();
              }}
            />
          </>
        ) : (
          <p className="max-w-[300px] border-[1.5px] border-dashed border-gold/60 px-4 py-3 text-center text-xs text-gold">
            イラストは、キャラを保存したあとに追加できます
          </p>
        )}
      </div>

      <form action={action} noValidate className="paper-card rotate-[0.4deg] px-6 pt-7 pb-8 sm:px-10">
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <div className="mb-6 flex justify-between gap-3 text-[0.7rem] tracking-[0.3em] text-ink-muted">
          <span>CHARACTER FILE&nbsp;&nbsp;No.{String(initial.no).padStart(3, "0")}</span>
          <span>＊は必須</span>
        </div>
        <div className="space-y-6">
          <FormMessage message={state.message} />
          <div className="grid gap-6 sm:grid-cols-[2fr_2fr_1fr]">
            <Field
              label="名前＊"
              name="name"
              required
              maxLength={100}
              defaultValue={initial.name}
              onChange={(e) => setName(e.target.value)}
              errors={err("name")}
            />
            <Field
              label="よみ・別名"
              name="nameKana"
              maxLength={100}
              defaultValue={initial.nameKana}
              errors={err("nameKana")}
            />
            <Field
              label="年齢"
              name="age"
              maxLength={50}
              defaultValue={initial.age}
              placeholder="17、数百歳 など"
              errors={err("age")}
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <Field
              label="種族"
              name="species"
              list="species-list"
              maxLength={100}
              defaultValue={initial.species}
              hint="今までの入力が候補に出ます（表記ゆれ防止）"
              errors={err("species")}
            />
            <Field
              label="所属・陣営"
              name="faction"
              list="faction-list"
              maxLength={100}
              defaultValue={initial.faction}
              errors={err("faction")}
            />
            <datalist id="species-list">
              {suggestions.species.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <datalist id="faction-list">
              {suggestions.factions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <TextArea
            label="性格"
            name="personality"
            rows={3}
            defaultValue={initial.personality}
            errors={err("personality")}
          />
          <TextArea
            label="プロフィール"
            name="profile"
            rows={5}
            defaultValue={initial.profile}
            errors={err("profile")}
          />
          <TagPicker
            tags={tags}
            selected={selected}
            onToggle={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
            onCreated={(tag) => {
              setTags((t) => [...t, tag].sort((a, b) => a.name.localeCompare(b.name, "ja")));
              setSelected((s) => [...s, tag.id]);
            }}
            errors={err("tagIds")}
          />
          {selected.map((id) => (
            <input key={id} type="hidden" name="tagIds" value={id} />
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink/20 pt-6">
          <div>{initial.id && <DeleteButton id={initial.id} />}</div>
          <div className="flex flex-wrap gap-3">
            <Link href={backHref} className="btn-secondary">
              キャンセル
            </Link>
            <button type="submit" disabled={pending} className="btn-primary px-7">
              {pending ? "保存中…" : "保存する"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function TextArea({
  label,
  name,
  errors,
  ...props
}: { label: string; name: string; errors?: string[] } & React.ComponentProps<"textarea">) {
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="block text-xs font-medium text-ink">
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        className="w-full resize-y border border-ink/30 bg-transparent p-3 font-serif leading-loose text-ink outline-none focus:border-ok aria-invalid:border-danger"
        {...props}
      />
      {errors?.length ? <p className="text-xs font-medium text-danger">{errors[0]}</p> : null}
    </div>
  );
}

function TagPicker({
  tags,
  selected,
  onToggle,
  onCreated,
  errors,
}: {
  tags: Tag[];
  selected: string[];
  onToggle: (id: string) => void;
  onCreated: (tag: Tag) => void;
  errors?: string[];
}) {
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string>();
  const [creating, startCreate] = useTransition();
  const create = () => {
    const name = draft.trim();
    if (!name) return;
    const existing = tags.find((t) => t.name === name.replace(/^#/, ""));
    if (existing) {
      if (!selected.includes(existing.id)) onToggle(existing.id);
      setDraft("");
      return;
    }
    startCreate(async () => {
      const r = await addTag(name);
      if (r.ok) {
        onCreated(r.tag);
        setDraft("");
        setMessage(undefined);
      } else setMessage(r.message);
    });
  };
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-medium text-ink">タグ</legend>
      <div className="flex flex-wrap gap-2">
        {tags.map((t) => {
          const on = selected.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(t.id)}
              className="border-2 border-ink/80 px-2.5 py-1 text-xs text-ink transition hover:border-ink aria-pressed:border-ink aria-pressed:bg-[var(--btn-bg)] aria-pressed:font-bold aria-pressed:text-[var(--btn-text)]"
            >
              #{t.name}
              {on && " ×"}
            </button>
          );
        })}
        {tags.length === 0 && <span className="text-xs text-ink-muted">まだタグがありません</span>}
      </div>
      <div className="flex max-w-sm items-center border-b-[1.5px] border-ink">
        <label htmlFor="new-tag" className="sr-only">
          新しいタグ
        </label>
        <input
          id="new-tag"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              create();
            }
          }}
          maxLength={51}
          placeholder="新しいタグを入力して Enter"
          className="w-full bg-transparent py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted/70"
        />
        <button
          type="button"
          onClick={create}
          disabled={creating}
          className="shrink-0 px-2 text-sm font-medium text-ok"
        >
          {creating ? "追加中…" : "＋ 追加"}
        </button>
      </div>
      {(message || errors?.length) && (
        <p className="text-xs font-medium text-danger">{message ?? errors?.[0]}</p>
      )}
    </fieldset>
  );
}

function DeleteButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="text-sm text-danger underline underline-offset-4"
      >
        このキャラを削除
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="text-ink">本当に削除しますか？（元に戻せません）</span>
      <button
        type="submit"
        formAction={removeCharacter}
        formNoValidate
        name="id"
        value={id}
        className="bg-danger px-4 py-2 font-bold text-white"
      >
        削除する
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="text-ink-muted underline underline-offset-4"
      >
        やめる
      </button>
    </div>
  );
}
