"use client";

import { type DragEvent, useCallback, useEffect, useRef, useState } from "react";
import { KIND_LABELS } from "@/schemas/illustration";

// SC-13 イラスト管理（モーダル、Figma「案B／イラスト管理（SC-13 モーダル）」）。
// 画像の追加・種類とキャプションの変更・並び替え・メインの指定・差し替え・削除を、その場で保存する。
// 通信は API（I01〜I06・C04）を使う。アップロードは進み具合を出すため XMLHttpRequest で送る。

type Item = {
  id: string;
  kindLabel: string;
  caption: string | null;
  drawnOn: string | null;
  isMain: boolean;
  thumbUrl: string;
  width: number;
  height: number;
};

type Upload = { key: string; count: number; progress: number };

const MAX_SIZE = 20 * 1024 * 1024;
const MAX_FILES = 10;
const TYPES = ["image/png", "image/jpeg", "image/webp"];
const ROTATIONS = [-1.5, 1, -1, 1.5, -0.5, 0.8];

/** API のエラー本文から、画面に出す文を取り出す */
async function errorText(res: Response | { status: number; body: string }): Promise<string> {
  try {
    const raw = res instanceof Response ? await res.text() : res.body;
    const { error } = JSON.parse(raw) as { error?: { message?: string; details?: { message: string }[] } };
    return error?.details?.[0]?.message ?? error?.message ?? "うまく保存できませんでした";
  } catch {
    return res.status === 413 ? "ファイルが大きすぎます" : "うまく保存できませんでした";
  }
}

/** 進み具合つきで送る。終わったら状態コードと本文を返す */
function send(method: "POST" | "PUT", url: string, body: FormData, onProgress: (ratio: number) => void) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

export function IllustrationManager({
  characterId,
  characterName,
  open,
  onClose,
}: {
  characterId: string;
  characterName: string;
  open: boolean;
  /** changed：何か変更したか（変更したら呼び出し側で表示を読み直す） */
  onClose: (changed: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [kind, setKind] = useState<string>(KIND_LABELS[0]);
  const [error, setError] = useState<string>();
  const [dropping, setDropping] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const changed = useRef(false);

  const base = `/api/v1/characters/${characterId}/illustrations`;

  const reload = useCallback(async () => {
    const res = await fetch(base, { cache: "no-store" });
    if (!res.ok) {
      setError(await errorText(res));
      return;
    }
    setItems(((await res.json()) as { items: Item[] }).items);
  }, [base]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      changed.current = false;
      setError(undefined);
      setItems(null);
      d.showModal();
      void reload();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, reload]);

  // 確認待ちの「削除」は、少し待つと元に戻す
  useEffect(() => {
    if (!confirmId) return;
    const t = setTimeout(() => setConfirmId(null), 3000);
    return () => clearTimeout(t);
  }, [confirmId]);

  const close = () => onClose(changed.current);

  /** 送る前に手元で分かる問題を確かめ、送れるものだけ残す */
  function accept(list: File[]): File[] {
    const problems: string[] = [];
    const ok = list.filter((f) => {
      if (!TYPES.includes(f.type)) problems.push(`${f.name}：PNG・JPEG・WebP 以外は登録できません`);
      else if (f.size > MAX_SIZE) problems.push(`${f.name}：20MBを超えています`);
      else return true;
      return false;
    });
    setError(problems.length ? problems.join("\n") : undefined);
    return ok;
  }

  async function upload(list: File[]) {
    const files = accept(list);
    // 一度に送れるのは10枚まで。多いときは10枚ずつ順に送る
    for (let i = 0; i < files.length; i += MAX_FILES) {
      const chunk = files.slice(i, i + MAX_FILES);
      const key = `${Date.now()}-${i}`;
      setUploads((u) => [...u, { key, count: chunk.length, progress: 0 }]);
      const body = new FormData();
      for (const f of chunk) body.append("file", f);
      body.append("kindLabel", kind);
      try {
        const res = await send("POST", base, body, (p) =>
          setUploads((u) => u.map((x) => (x.key === key ? { ...x, progress: p } : x))),
        );
        if (res.status === 201) changed.current = true;
        else setError(await errorText(res));
      } catch {
        setError("通信できませんでした。接続を確かめてやり直してください");
      } finally {
        setUploads((u) => u.filter((x) => x.key !== key));
        await reload();
      }
    }
  }

  async function patch(id: string, data: Record<string, unknown>) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/v1/illustrations/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) setError(await errorText(res));
      else changed.current = true;
    } finally {
      setBusyId(null);
    }
  }

  async function makeMain(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/v1/characters/${characterId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mainIllustrationId: id }),
      });
      if (!res.ok) setError(await errorText(res));
      else {
        changed.current = true;
        setItems((list) => list?.map((x) => ({ ...x, isMain: x.id === id })) ?? list);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function replace(id: string, file: File) {
    const [ok] = accept([file]);
    if (!ok) return;
    setBusyId(id);
    try {
      const body = new FormData();
      body.append("file", ok);
      const res = await send("PUT", `/api/v1/illustrations/${id}/file`, body, () => {});
      if (res.status === 200) changed.current = true;
      else setError(await errorText(res));
    } catch {
      setError("通信できませんでした。接続を確かめてやり直してください");
    } finally {
      setBusyId(null);
      await reload();
    }
  }

  async function remove(id: string) {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setConfirmId(null);
    setBusyId(id);
    try {
      const res = await fetch(`/api/v1/illustrations/${id}`, { method: "DELETE" });
      if (!res.ok) setError(await errorText(res));
      else changed.current = true;
    } finally {
      setBusyId(null);
      await reload();
    }
  }

  /** 並び替え：画面をすぐ並べ替えてから保存する。失敗したら読み直す */
  async function move(id: string, to: number) {
    if (!items) return;
    const from = items.findIndex((x) => x.id === id);
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    setItems(next);
    await patch(id, { sortOrder: to });
    await reload();
  }

  const onDropZone = (e: DragEvent) => {
    e.preventDefault();
    setDropping(false);
    if (e.dataTransfer.files.length) void upload([...e.dataTransfer.files]);
  };

  const count = items?.length ?? 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ill-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(1040px,calc(100%-24px))] max-w-none overflow-visible bg-transparent p-0 backdrop:bg-black/60"
    >
      <div className="paper-card relative max-h-[calc(100dvh-48px)] overflow-y-auto px-5 pt-7 pb-6 sm:px-10">
        <span className="tape -top-3 left-1/2 -translate-x-1/2 -rotate-3" aria-hidden="true" />
        <p className="text-[0.7rem] tracking-[0.3em] text-ink-muted">ILLUSTRATIONS ── {characterName}</p>
        <h2 id="ill-title" className="heading-film heading-film-ink mt-1 text-3xl text-ink">
          イラスト管理
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="閉じる"
          className="absolute top-4 right-5 text-3xl leading-none font-bold text-ink hover:text-ok"
        >
          ×
        </button>

        {/* 追加。ドロップできない人は、中のファイル選択（クリック・キーボード）で同じことができる */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: ドロップの受け口。操作はファイル選択でも行える */}
        <div
          className={`mt-5 flex flex-wrap items-center justify-between gap-4 border-[2.5px] border-dashed border-ink px-5 py-5 transition ${dropping ? "bg-[#ffe75a]" : "bg-[#fff7cc]"}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDropping(true);
          }}
          onDragLeave={() => setDropping(false)}
          onDrop={onDropZone}
        >
          <label className="min-w-0 flex-1 cursor-pointer">
            <span className="block text-base font-bold sm:text-lg">
              ＋ ここに画像をドロップ、またはクリックして選ぶ
            </span>
            <span className="mt-1 block text-xs text-ink-muted">
              PNG・JPEG・WebP ／ 1枚20MBまで ／ 一度に10枚まで
            </span>
            <input
              type="file"
              multiple
              accept={TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                if (files.length) void upload(files);
              }}
            />
          </label>
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-1.5 text-[0.7rem] font-bold text-ink-muted">追加するときの種類</legend>
            {KIND_LABELS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className="border-2 border-ink bg-paper px-2.5 py-1 text-xs font-bold text-ink aria-pressed:bg-[var(--btn-bg)] aria-pressed:text-[var(--btn-text)]"
              >
                {k}
              </button>
            ))}
          </fieldset>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 border-2 border-danger bg-danger/10 px-3 py-2 text-sm whitespace-pre-line text-danger"
          >
            {error}
          </p>
        )}

        {/* 一覧 */}
        <p className="mt-6 text-xs text-ink-muted">
          {items === null
            ? "読み込んでいます…"
            : count === 0 && uploads.length === 0
              ? "まだイラストがありません。上の欄から追加してください。"
              : `${count}枚 ── ドラッグか ‹ › で並び替え（左から順に本に載ります）`}
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))]">
          {items?.map((it, i) => (
            <li
              key={it.id}
              draggable={busyId === null}
              onDragStart={(e) => {
                setDragId(it.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => dragId && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId) void move(dragId, i);
                setDragId(null);
              }}
              className={`relative bg-paper-2 p-2.5 pb-3 transition ${it.isMain ? "sticker-main" : "sticker"} ${dragId === it.id ? "opacity-40" : ""} ${busyId === it.id ? "pointer-events-none opacity-70" : ""}`}
              style={{ rotate: `${ROTATIONS[i % ROTATIONS.length]}deg` }}
            >
              <span className="hung-clip" aria-hidden="true" />
              <div className="relative aspect-[4/5] overflow-hidden bg-black">
                {/* biome-ignore lint/performance/noImgElement: ログインが必要な画像APIから読むため */}
                <img
                  src={it.thumbUrl}
                  alt={`${it.kindLabel}${it.caption ? `「${it.caption}」` : ""}`}
                  className="h-full w-full object-cover"
                  draggable={false}
                />
                {it.isMain && (
                  <span className="absolute bottom-1.5 left-1.5 border-2 border-ink bg-[var(--green)] px-2 py-0.5 text-[0.7rem] font-bold text-white">
                    ★ メイン
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-1">
                <select
                  aria-label="種類"
                  value={
                    KIND_LABELS.includes(it.kindLabel as (typeof KIND_LABELS)[number]) ? it.kindLabel : ""
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    setItems((l) => l?.map((x) => (x.id === it.id ? { ...x, kindLabel: v } : x)) ?? l);
                    void patch(it.id, { kindLabel: v });
                  }}
                  className="min-w-0 flex-1 border-[1.5px] border-ink bg-paper px-1 py-0.5 text-xs font-bold text-ink"
                >
                  {!KIND_LABELS.includes(it.kindLabel as (typeof KIND_LABELS)[number]) && (
                    <option value="">{it.kindLabel}</option>
                  )}
                  {KIND_LABELS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="左へ移す"
                  disabled={i === 0}
                  onClick={() => void move(it.id, i - 1)}
                  className="px-1.5 text-lg leading-none text-ink disabled:opacity-25"
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="右へ移す"
                  disabled={i === count - 1}
                  onClick={() => void move(it.id, i + 1)}
                  className="px-1.5 text-lg leading-none text-ink disabled:opacity-25"
                >
                  ›
                </button>
              </div>
              <input
                aria-label="キャプション"
                defaultValue={it.caption ?? ""}
                maxLength={200}
                placeholder="キャプションを書く"
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={(e) => {
                  const v = e.currentTarget.value.trim();
                  if (v !== (it.caption ?? "")) {
                    setItems((l) => l?.map((x) => (x.id === it.id ? { ...x, caption: v || null } : x)) ?? l);
                    void patch(it.id, { caption: v });
                  }
                }}
                className="mt-2 w-full border-0 border-b-[1.5px] border-ink bg-transparent px-0 py-1 text-sm text-ink outline-none placeholder:text-ink-muted/60 focus:border-ok"
              />
              <label className="mt-2 flex items-center gap-2 text-[0.7rem] text-ink-muted">
                描いた日
                <input
                  type="date"
                  defaultValue={it.drawnOn ?? ""}
                  max={new Date().toISOString().slice(0, 10)}
                  onBlur={(e) => {
                    const v = e.currentTarget.value || null;
                    if (v !== it.drawnOn) {
                      setItems((l) => l?.map((x) => (x.id === it.id ? { ...x, drawnOn: v } : x)) ?? l);
                      void patch(it.id, { drawnOn: v });
                    }
                  }}
                  className="min-w-0 flex-1 border-0 border-b-[1.5px] border-ink bg-transparent px-0 py-0.5 text-xs text-ink outline-none focus:border-ok"
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={it.isMain}
                  onClick={() => void makeMain(it.id)}
                  className="btn-secondary px-2.5 py-1 text-[0.7rem] tracking-wider disabled:bg-[var(--green)] disabled:text-white"
                >
                  {it.isMain ? "メイン中" : "メインにする"}
                </button>
                <label className="btn-secondary cursor-pointer px-2.5 py-1 text-[0.7rem] tracking-wider">
                  差し替え
                  <input
                    type="file"
                    accept={TYPES.join(",")}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void replace(it.id, f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void remove(it.id)}
                  className={`btn-secondary px-2.5 py-1 text-[0.7rem] tracking-wider ${confirmId === it.id ? "bg-danger! text-white!" : "text-danger!"}`}
                >
                  {confirmId === it.id ? "本当に削除" : "削除"}
                </button>
              </div>
            </li>
          ))}
          {uploads.flatMap((u) =>
            Array.from({ length: u.count }, (_, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 送信中の仮の枠。並びが変わらず、終われば消える
              <li key={`${u.key}-${k}`} className="sticker relative bg-paper-2 p-2.5 pb-3" aria-live="polite">
                <div className="grid aspect-[4/5] place-items-center bg-ink/70 text-center text-xs font-bold text-white">
                  <span>
                    {u.progress < 1 ? `送信中… ${Math.round(u.progress * 100)}%` : "変換中…"}
                    <span className="mx-auto mt-2 block h-2 w-28 border-[1.5px] border-ink bg-white">
                      <span
                        className="block h-full bg-[var(--desk)] transition-[width]"
                        style={{ width: `${Math.round(u.progress * 100)}%` }}
                      />
                    </span>
                  </span>
                </div>
              </li>
            )),
          )}
        </ul>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink/20 pt-5">
          <p className="text-xs text-ink-muted">
            変更はその場で保存されます。メインのイラストは図鑑の写真と本の見開きに使われます。
          </p>
          <button type="button" onClick={close} className="btn-primary">
            閉じる
          </button>
        </div>
      </div>
    </dialog>
  );
}
