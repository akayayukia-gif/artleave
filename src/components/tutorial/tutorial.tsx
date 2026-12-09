"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { finishTutorialAction, startTutorialAction } from "./actions";

// 初回チュートリアル（Figma「チュートリアル①〜④」）。
// 画面を暗くして、案内したい部品だけを明るく見せ、横に吹き出しを出す。明るい部品はそのまま押せる。

type Sample = { characterId: string; termId: string };
type Rect = { top: number; left: number; width: number; height: number };

const PAD = 10;
const TOTAL = 3;

/** 案内したい部品の位置を追いかける（スクロール・画面の大きさ・描画の変化に合わせる） */
function useTargetRect(selector: string | null) {
  const [rect, setRect] = useState<Rect | null>(null);
  useEffect(() => {
    if (!selector) {
      setRect(null);
      return;
    }
    let raf = 0;
    let last = "";
    const tick = () => {
      const el = [...document.querySelectorAll<HTMLElement>(selector)].find((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden";
      });
      const r = el?.getBoundingClientRect();
      const next = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setRect(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selector]);
  return rect;
}

export function Tutorial({ sample }: { sample: Sample | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [finishing, startFinish] = useTransition();
  const [done, setDone] = useState(false);
  const started = useRef(false);

  // サンプルがまだなければ入れる
  useEffect(() => {
    if (sample || started.current) return;
    started.current = true;
    startTutorialAction().then(() => router.refresh());
  }, [sample, router]);

  const finish = () =>
    startFinish(async () => {
      await finishTutorialAction();
      router.push("/");
      router.refresh();
    });

  const bookPath = sample ? `/characters/${sample.characterId}` : "";
  const onBook = sample !== null && pathname === bookPath;
  const coverRect = useTargetRect(onBook ? 'button[aria-label$="ひらく"]' : null);

  let step: {
    n: number;
    selector: string | null;
    title: string;
    body: string;
    action: string;
    onAction: () => void;
  } | null = null;

  if (!sample) step = null;
  else if (done) {
    step = {
      n: 0,
      selector: null,
      title: "準備ができました",
      body: "サンプルのキャラ・用語・タグは、ここで消えます。「＋ 新しいキャラ」から、あなたのキャラを登録しましょう。チュートリアルは、設定からもう一度見られます。",
      action: finishing ? "片付けています…" : "はじめる",
      onAction: finish,
    };
  } else if (pathname === "/") {
    step = {
      n: 1,
      selector: `main a[href="${bookPath}"]`,
      title: "ようこそ、Artリーブへ",
      body: "サンプルのキャラを1人入れておきました。写真を押すと、閉じた本が出ます。表紙を押して、本をひらいてみましょう。",
      action: "写真を押す",
      onAction: () => router.push(bookPath),
    };
  } else if (onBook && coverRect) {
    step = {
      n: 1,
      selector: 'button[aria-label$="ひらく"]',
      title: "表紙を押して、本をひらく",
      body: "キャラのページは本になっています。表紙を押すと、ページがめくれて見開きが出ます。",
      action: "ひらく",
      onAction: () => document.querySelector<HTMLButtonElement>('button[aria-label$="ひらく"]')?.click(),
    };
  } else if (onBook) {
    step = {
      n: 2,
      selector: '[role="tablist"]',
      title: "本をめくるように見返す",
      body: "右のインデックスで、プロフィール・カラーパレット・参考資料・履歴を切り替えます。関連用語の「2年A組」を押すと、世界観のページへ移ります。",
      action: "次へ →",
      onAction: () => router.push(`/terms/${sample.termId}`),
    };
  } else if (pathname.startsWith("/terms")) {
    step = {
      n: 3,
      selector: 'nav[aria-label="用語のツリー"]',
      title: "用語は階層で整理できる",
      body: "「桜ヶ丘高校」の下に「2年A組」があります。用語をドラッグして、ほかの用語の上に落とすと親子に、あいだに落とすと順番が変わります。",
      action: "次へ →",
      onAction: () => setDone(true),
    };
  }

  const rect = useTargetRect(step?.selector ?? null);

  if (!sample) return null;
  if (!step) {
    // 案内していない画面にいるとき
    return (
      <div className="fixed right-4 bottom-4 z-[60] flex items-center gap-3 border-2 border-[#121212] bg-[#fffdf5] px-4 py-2.5 text-sm text-[#121212] shadow-[4px_4px_0_#121212]">
        <span className="font-bold">チュートリアル中</span>
        <button type="button" onClick={() => router.push("/")} className="font-bold text-[#d4116e] underline">
          図鑑へ戻る
        </button>
        <button type="button" onClick={finish} disabled={finishing} className="text-xs text-[#666]">
          とばす
        </button>
      </div>
    );
  }
  return (
    <Coach key={`${step.n}-${step.title}`} step={step} rect={rect} onSkip={finish} skipping={finishing} />
  );
}

function Coach({
  step,
  rect,
  onSkip,
  skipping,
}: {
  step: {
    n: number;
    selector: string | null;
    title: string;
    body: string;
    action: string;
    onAction: () => void;
  };
  rect: Rect | null;
  onSkip: () => void;
  skipping: boolean;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1280, h: 800 });
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  const waiting = step.selector !== null && rect === null;
  const hole = rect && {
    top: rect.top - PAD,
    left: rect.left - PAD,
    width: rect.width + PAD * 2,
    height: rect.height + PAD * 2,
  };

  // 吹き出しの置き場所：右に入れば右、だめなら左、それもだめなら下
  const BW = Math.min(400, size.w - 32);
  let pos: { top: number; left: number };
  if (!hole) pos = { top: Math.max(16, size.h / 2 - 140), left: (size.w - BW) / 2 };
  else if (hole.left + hole.width + 24 + BW < size.w - 16)
    pos = { top: hole.top, left: hole.left + hole.width + 24 };
  else if (hole.left - 24 - BW > 16) pos = { top: hole.top, left: hole.left - 24 - BW };
  else pos = { top: hole.top + hole.height + 20, left: Math.max(16, Math.min(hole.left, size.w - BW - 16)) };
  pos.top = Math.max(80, Math.min(pos.top, size.h - 300));

  const dim = "fixed z-[60] bg-black/55";
  return (
    <>
      {hole ? (
        <>
          <div
            aria-hidden="true"
            className={dim}
            style={{ top: 0, left: 0, right: 0, height: Math.max(0, hole.top) }}
          />
          <div
            aria-hidden="true"
            className={dim}
            style={{ top: hole.top + hole.height, left: 0, right: 0, bottom: 0 }}
          />
          <div
            aria-hidden="true"
            className={dim}
            style={{ top: hole.top, left: 0, width: Math.max(0, hole.left), height: hole.height }}
          />
          <div
            aria-hidden="true"
            className={dim}
            style={{ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[61] border-4 border-dashed border-[#ff2e88]"
            style={hole}
          />
        </>
      ) : (
        <div aria-hidden="true" className={`${dim} inset-0`} />
      )}
      {!waiting && (
        <div
          ref={ref}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="fixed z-[62] border-[2.5px] border-[#121212] bg-[#fffdf5] p-6 pb-5 text-[#121212] shadow-[7px_7px_0_#121212] outline-none"
          style={{ ...pos, width: BW }}
        >
          <span
            aria-hidden="true"
            className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-3 bg-[rgb(34_211_197/0.9)]"
          />
          {step.n > 0 && (
            <p className="text-xs font-bold tracking-wider text-[#d4116e]">
              STEP {step.n} / {TOTAL}
            </p>
          )}
          <h2 id={titleId} className="mt-1 font-serif text-[1.4rem] leading-snug font-bold">
            {step.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed">{step.body}</p>
          <div className="mt-4 flex items-center justify-between gap-3">
            {step.n > 0 ? (
              <button
                type="button"
                onClick={onSkip}
                disabled={skipping}
                className="text-xs text-[#666] hover:underline"
              >
                チュートリアルをとばす
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={step.onAction}
              disabled={skipping}
              className="bg-[#121212] px-4 py-2.5 text-sm font-bold text-[#f8d81d] shadow-[4px_4px_0_#ff2e88]"
            >
              {step.action}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
