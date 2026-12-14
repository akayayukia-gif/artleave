"use client";

import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IllustrationManager } from "@/components/illustration-manager";
import { PaletteEditor } from "@/components/palette-editor";
import { PortraitPlaceholder } from "@/components/polaroid";
import { type PaletteUsage, USAGE_LABEL } from "@/schemas/palette";
import { ReferenceBoards } from "./reference-boards";

// SC-11 キャラクター詳細（鑑賞モード）。図鑑の見開き1ページとして表示する（画面設計書 SC-11「本の演出」）。
// - 初めて開くとき（タブを閉じるまでに1回）：表紙が開き、ページがパラパラめくれてから止まる
// - 前後のキャラ・インデックスの切り替え：ページがめくれる（左右キー・スワイプも可）
// - 演出中にクリック・キー操作をするとすぐ終わる。動きを減らす設定と狭い画面では、めくらずに切り替える

export type BookCharacter = {
  id: string;
  name: string;
  nameKana: string | null;
  personality: string | null;
  age: string | null;
  species: string | null;
  faction: string | null;
  profile: string | null;
  mainIllustrationId: string | null;
  tags: { id: string; name: string }[];
  terms: { id: string; name: string }[];
  illustrations: {
    id: string;
    kindLabel: string;
    caption: string | null;
    thumbUrl: string;
    displayUrl: string;
  }[];
  paletteColors: { id: string; name: string | null; hex: string; usage: string }[];
  createdAt: string | Date;
  updatedAt: string | Date;
};

type Tab = "profile" | "palette" | "boards" | "history";
const TABS: { id: Tab; label: string; color: string }[] = [
  { id: "profile", label: "プロフィール", color: "var(--tab-1)" },
  { id: "palette", label: "カラーパレット", color: "var(--tab-2)" },
  { id: "boards", label: "参考資料", color: "var(--tab-3)" },
  { id: "history", label: "履歴", color: "var(--tab-4)" },
];
const RIFFLE_PAGES = ["p1", "p2", "p3", "p4", "p5", "p6"];

/** めくる演出をしてよいか（動きを減らす設定でなく、見開きで表示できる幅がある） */
const animatedEnough = () =>
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
  window.matchMedia("(min-width: 900px)").matches;
const FLIP_MS = 680;

type Leaf = { dir: "forward" | "backward"; front: ReactNode; back: ReactNode; done: () => void };

export function Book({ initial, order }: { initial: BookCharacter; order: { id: string; name: string }[] }) {
  const [left, setLeft] = useState(initial);
  const [right, setRight] = useState<{ c: BookCharacter; tab: Tab }>({ c: initial, tab: "profile" });
  const [leaf, setLeaf] = useState<Leaf | null>(null);
  // pending：準備中／closed：閉じた本（押すと開く）／riffle：開く演出中／done：開いた
  const [intro, setIntro] = useState<"pending" | "closed" | "riffle" | "done">("pending");
  const [toast, setToast] = useState<string>();
  const [managing, setManaging] = useState(false);
  const [editingPalette, setEditingPalette] = useState(false);
  const leafRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);
  const cache = useRef(new Map<string, BookCharacter>([[initial.id, initial]]));

  const current = right.c;
  const index = order.findIndex((o) => o.id === current.id);
  const prev = index > 0 ? order[index - 1] : undefined;
  const next = index >= 0 && index < order.length - 1 ? order[index + 1] : undefined;
  const noOf = (c: BookCharacter) => Math.max(1, order.findIndex((o) => o.id === c.id) + 1);

  // 広い画面では、開くたびに閉じた本から始める（狭い画面は1列なのですぐ開く）
  useEffect(() => {
    const riffle = window.matchMedia("(min-width: 900px)").matches;
    setIntro(riffle ? "closed" : "done");
    if (!riffle && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      bookRef.current?.animate(
        [
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 320, easing: "ease-out" },
      );
    }
  }, []);

  // 閉じた本を出すとき：下からふわっと置く
  useLayoutEffect(() => {
    if (intro !== "closed" || !bookRef.current) return;
    bookRef.current.animate(
      [
        { opacity: 0, transform: "translateX(-25%) translateY(18px) scale(.98)" },
        { opacity: 1, transform: "translateX(-25%)" },
      ],
      { duration: 360, easing: "ease-out" },
    );
  }, [intro]);

  // 表紙をめくりながら本を真ん中へ寄せ → 白紙のページ6枚 → そのキャラの左ページ、の順にめくる
  useLayoutEffect(() => {
    if (intro !== "riffle" || !bookRef.current) return;
    const leaves = [...bookRef.current.querySelectorAll<HTMLElement>("[data-riffle]")];
    const anims: Animation[] = [];
    const timers: number[] = [];
    anims.push(
      bookRef.current.animate([{ transform: "translateX(-25%)" }, { transform: "none" }], {
        duration: 520,
        easing: "cubic-bezier(.5,.1,.3,1)",
      }),
    );
    leaves.forEach((el, i) => {
      const delay = i === 0 ? 0 : 420 + (i - 1) * 60;
      const dur = i === 0 ? 560 : 330;
      el.style.zIndex = String(40 - i);
      anims.push(
        el.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }], {
          duration: dur,
          delay,
          easing: "cubic-bezier(.5,.1,.3,1)",
          fill: "forwards",
        }),
      );
      // 90度を越えたら、左側に積み重なる順に入れ替える
      timers.push(window.setTimeout(() => (el.style.zIndex = String(21 + i)), delay + dur / 2));
    });
    running.current = anims;
    Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => {
      for (const t of timers) clearTimeout(t);
      running.current = [];
      setIntro("done");
    });
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [intro]);

  // ページをめくるアニメーション
  useLayoutEffect(() => {
    if (!leaf || !leafRef.current) return;
    const el = leafRef.current;
    const deg = leaf.dir === "forward" ? -180 : 180;
    const a = el.animate([{ transform: "rotateY(0deg)" }, { transform: `rotateY(${deg}deg)` }], {
      duration: FLIP_MS,
      easing: "cubic-bezier(.45,.05,.3,1)",
      fill: "forwards",
    });
    const shades = [...el.querySelectorAll<HTMLElement>(".shade")].map((s) =>
      s.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: FLIP_MS }),
    );
    running.current = [a, ...shades];
    a.finished
      .catch(() => undefined)
      .then(() => {
        running.current = [];
        leaf.done();
      });
  }, [leaf]);

  const busy = intro !== "done" || leaf !== null;
  // 動きを減らす設定のときは、めくらずにすぐ開く
  const open = () => setIntro((s) => (s === "closed" ? (animatedEnough() ? "riffle" : "done") : s));
  const skip = useCallback(() => {
    for (const a of running.current) a.finish();
  }, []);

  /** 右（次へ）または左（前へ）にめくって、新しい内容を表示する */
  const turn = (dir: "forward" | "backward", c: BookCharacter, tab: Tab) => {
    if (!animatedEnough()) {
      setLeft(c);
      setRight({ c, tab });
      bookRef.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 200 });
      return;
    }
    if (dir === "forward") {
      const from = right;
      setRight({ c, tab });
      setLeaf({
        dir,
        front: <RightPage c={from.c} tab={from.tab} no={noOf(from.c)} />,
        back: <LeftPage c={c} no={noOf(c)} />,
        done: () => {
          setLeft(c);
          setLeaf(null);
        },
      });
    } else {
      const from = left;
      setLeft(c);
      setLeaf({
        dir,
        front: <LeftPage c={from} no={noOf(from)} />,
        back: <RightPage c={c} tab={tab} no={noOf(c)} />,
        done: () => {
          setRight({ c, tab });
          setLeaf(null);
        },
      });
    }
  };

  async function load(id: string, fresh = false): Promise<BookCharacter | null> {
    const hit = cache.current.get(id);
    if (hit && !fresh) return hit;
    const res = await fetch(`/api/v1/characters/${id}`, fresh ? { cache: "no-store" } : undefined);
    if (!res.ok) return null;
    const c = (await res.json()) as BookCharacter;
    cache.current.set(id, c);
    return c;
  }

  // 前後のキャラを先に読み込んでおき、めくるときに待たせない
  useEffect(() => {
    for (const o of [prev, next]) if (o) void load(o.id);
  });

  const go = async (target: { id: string } | undefined, dir: "forward" | "backward") => {
    if (!target || busy) return;
    const c = await load(target.id);
    if (!c) {
      setToast("ページを開けませんでした。図鑑から開き直してください");
      return;
    }
    window.history.replaceState(null, "", `/characters/${c.id}`);
    turn(dir, c, right.tab);
  };

  const selectTab = (tab: Tab) => {
    if (busy || tab === right.tab) return;
    const dir =
      TABS.findIndex((t) => t.id === tab) > TABS.findIndex((t) => t.id === right.tab)
        ? "forward"
        : "backward";
    turn(dir, current, tab);
  };

  // 左右キーでページ送り。演出中は何かキーを押すと終わる
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (document.querySelector("dialog[open]")) return;
      if (intro === "closed") {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
        return;
      }
      if (busy) return skip();
      if (e.key === "ArrowRight") void go(next, "forward");
      if (e.key === "ArrowLeft") void go(prev, "backward");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const touchX = useRef<number | null>(null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-6 pb-2">
        <Link href="/" className="text-sm text-muted hover:text-text">
          ← 図鑑へ戻る
        </Link>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setManaging(true)} className="btn-secondary">
            イラスト管理
          </button>
          <Link href={`/characters/${current.id}/edit`} className="btn-primary">
            編集する
          </Link>
        </div>
      </div>

      <PaletteEditor
        characterId={current.id}
        characterName={current.name}
        illustrations={current.illustrations}
        open={editingPalette}
        onClose={async (changed) => {
          setEditingPalette(false);
          if (!changed) return;
          const c = await load(current.id, true);
          if (!c) return;
          setLeft((l) => (l.id === c.id ? c : l));
          setRight((r) => (r.c.id === c.id ? { ...r, c } : r));
        }}
      />

      <IllustrationManager
        characterId={current.id}
        characterName={current.name}
        open={managing}
        onClose={async (changed) => {
          setManaging(false);
          if (!changed) return;
          // 変更したイラストを本に反映する（めくり中でなければすぐ差し替える）
          const c = await load(current.id, true);
          if (!c) return;
          setLeft((l) => (l.id === c.id ? c : l));
          setRight((r) => (r.c.id === c.id ? { ...r, c } : r));
        }}
      />

      <fieldset
        aria-label={`${current.name}のページ`}
        className="book-stage m-0 min-w-0 border-0 p-0 py-4 lg:mr-12"
        onKeyDownCapture={() => intro !== "closed" && busy && skip()}
        onClickCapture={(e) => {
          if (intro === "closed") {
            e.stopPropagation();
            open();
            return;
          }
          if (busy) {
            e.stopPropagation();
            skip();
          }
        }}
        onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const x0 = touchX.current;
          touchX.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (x0 == null || x1 == null || Math.abs(x1 - x0) < 60) return;
          void (x1 < x0 ? go(next, "forward") : go(prev, "backward"));
        }}
      >
        <div
          ref={bookRef}
          className={`book mx-auto max-w-[1180px] ${intro === "pending" ? "book-pending" : ""} ${intro === "closed" ? "is-closed" : ""}`}
        >
          <div
            className="book-page is-left"
            style={intro === "riffle" || intro === "closed" ? { visibility: "hidden" } : undefined}
          >
            <LeftPage c={left} no={noOf(left)} />
          </div>
          <div className="book-page is-right">
            <RightPage
              c={right.c}
              tab={right.tab}
              no={noOf(right.c)}
              onCopy={setToast}
              onEditPalette={() => setEditingPalette(true)}
            />
          </div>

          {(intro === "riffle" || intro === "closed") && (
            <>
              <div
                data-riffle
                data-cover
                className="book-leaf is-forward"
                style={{ zIndex: 40 }}
                aria-hidden="true"
              >
                <div className="face book-cover">
                  <div>
                    {/* biome-ignore lint/performance/noImgElement: めくりの演出中に読み込みを待たせないよう、そのまま出す */}
                    <img src="/brand/logo-white.png" alt="Artリーブ" className="mx-auto h-20 w-auto" />
                    <p className="mt-3 text-xs tracking-[0.5em]">CHARACTER ALBUM</p>
                  </div>
                </div>
                <div className="face back book-inside" />
              </div>
              {RIFFLE_PAGES.map((key, i) => (
                // 白紙のページ。最後の1枚の裏が、そのキャラの左ページになる
                <div
                  key={key}
                  data-riffle
                  className="book-leaf is-forward"
                  style={{ zIndex: 39 - i }}
                  aria-hidden="true"
                >
                  <div className="face" />
                  <div className="face back">
                    {i === 5 && (
                      <div className="book-page is-left">
                        <LeftPage c={left} no={noOf(left)} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </>
          )}

          {leaf && (
            <div
              ref={leafRef}
              className={`book-leaf ${leaf.dir === "forward" ? "is-forward" : "is-backward"}`}
              aria-hidden="true"
            >
              <div className="face">
                <div className={`book-page ${leaf.dir === "forward" ? "is-right" : "is-left"}`}>
                  {leaf.front}
                </div>
                <span className="shade" />
              </div>
              <div className="face back">
                <div className={`book-page ${leaf.dir === "forward" ? "is-left" : "is-right"}`}>
                  {leaf.back}
                </div>
                <span className="shade" />
              </div>
            </div>
          )}

          {/* 閉じた本：表紙を押すと開く */}
          {intro === "closed" && (
            <button
              type="button"
              onClick={open}
              aria-label={`${current.name}のページをひらく`}
              className="group absolute top-0 bottom-0 left-1/2 z-[45] w-1/2 cursor-pointer outline-offset-8"
            >
              <span className="absolute -bottom-14 left-1/2 -translate-x-1/2 bg-ink px-4 py-1.5 text-sm font-bold whitespace-nowrap text-[var(--btn-text)]">
                タップしてひらく
              </span>
            </button>
          )}

          {/* しおり */}
          <span
            aria-hidden="true"
            className={`${intro === "closed" ? "invisible" : ""} absolute -top-2.5 left-[calc(50%-64px)] z-[6] hidden h-[220px] w-[30px] bg-ok shadow-[3px_3px_0_var(--edge)] [clip-path:polygon(0_0,100%_0,100%_100%,50%_91%,0_100%)] min-[900px]:block`}
          />

          {/* インデックスタブ（広い画面では本の右端、狭い画面では上に並べる） */}
          <div
            role="tablist"
            aria-label="ページ"
            className={`${intro === "closed" ? "invisible" : ""} order-first flex flex-wrap gap-1.5 min-[900px]:absolute min-[900px]:top-10 min-[900px]:-right-11 min-[900px]:z-[4] min-[900px]:flex-col min-[900px]:gap-2`}
          >
            {TABS.map((t) => {
              const on = right.tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => selectTab(t.id)}
                  style={{ background: t.color }}
                  className={`rounded-t-md px-4 py-2 font-serif text-sm tracking-wider text-ink sticker-sm transition min-[900px]:h-28 min-[900px]:w-11 min-[900px]:rounded-none min-[900px]:rounded-r-md min-[900px]:px-0 min-[900px]:[writing-mode:vertical-rl] ${on ? "font-bold" : "min-[900px]:-translate-x-1.5"}`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>

      <nav
        className="mx-auto flex max-w-[1180px] justify-between gap-3 pt-2 pb-16 font-serif text-sm lg:mr-12"
        aria-label="ページ送り"
      >
        <button
          type="button"
          onClick={() => go(prev, "backward")}
          disabled={!prev}
          className="text-muted hover:text-text disabled:invisible"
        >
          ‹ 前のキャラ　{prev?.name}
        </button>
        <button
          type="button"
          onClick={() => go(next, "forward")}
          disabled={!next}
          className="text-muted hover:text-text disabled:invisible"
        >
          次のキャラ　{next?.name} ›
        </button>
      </nav>

      <output
        aria-live="polite"
        className={`fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 bg-ink px-4 py-2.5 text-sm text-paper shadow-lg transition ${toast ? "opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}
      >
        {toast}
      </output>
    </>
  );
}

// ---------- ページの中身 ----------

function Folio({ n }: { n: number }) {
  return (
    <div className="absolute right-0 bottom-4 left-0 text-center font-serif text-xs tracking-[0.3em] text-ink-muted">
      — {n} —
    </div>
  );
}

function LeftPage({ c, no }: { c: BookCharacter; no: number }) {
  const ordered = [
    ...c.illustrations.filter((i) => i.id === c.mainIllustrationId),
    ...c.illustrations.filter((i) => i.id !== c.mainIllustrationId),
  ];
  const [shownId, setShownId] = useState<string | null>(null);
  const main = ordered.find((i) => i.id === shownId) ?? ordered[0];
  const others = ordered.filter((i) => i.id !== main?.id).slice(0, 4);
  return (
    <>
      <div className="relative mx-auto mt-4 w-[min(78%,360px)] sticker -rotate-3 bg-paper-2 p-3.5 pb-14">
        <span className="tape -top-3 left-[18%] rotate-[8deg]" />
        <span className="tape tape-alt -top-3 right-[12%] -rotate-[10deg]" />
        <div className="film-tone aspect-[4/5] overflow-hidden bg-black">
          {main ? (
            // biome-ignore lint/performance/noImgElement: ログインが必要な画像APIから読むため
            <img
              key={main.id}
              src={main.displayUrl}
              alt={`${c.name}のイラスト（${main.kindLabel}）`}
              className="fade-in h-full w-full object-cover"
            />
          ) : (
            <PortraitPlaceholder seed={c.id} label={`${c.name}（イラスト未登録）`} />
          )}
        </div>
        <div className="absolute right-4 bottom-3.5 left-4 flex justify-between gap-2 font-serif">
          <span className={`truncate ${main?.caption ? "prose-text" : ""}`}>{main?.caption || c.name}</span>
          <span className="shrink-0 self-center font-sans text-[0.7rem] text-ink-muted">
            {main ? main.kindLabel : "イラスト未登録"}
          </span>
        </div>
      </div>
      {others.length > 0 && (
        <ul className="relative z-[1] -mt-4 flex justify-center gap-3 px-2" aria-label="ほかのイラスト">
          {others.map((i, k) => (
            <li key={i.id}>
              <button
                type="button"
                onClick={() => setShownId(i.id)}
                className="sticker-sm block w-[68px] bg-paper-2 p-1 pb-4 transition hover:-translate-y-1"
                style={{ rotate: `${[-5, 4, -2, 6][k]}deg` }}
                aria-label={`${i.kindLabel}${i.caption ? `「${i.caption}」` : ""}を表示`}
              >
                {/* biome-ignore lint/performance/noImgElement: ログインが必要な画像APIから読むため */}
                <img src={i.thumbUrl} alt="" className="aspect-[4/5] w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Folio n={no * 2 + 10} />
    </>
  );
}

function RightPage({
  c,
  tab,
  no,
  onCopy,
  onEditPalette,
}: {
  c: BookCharacter;
  tab: Tab;
  no: number;
  onCopy?: (message: string) => void;
  onEditPalette?: () => void;
}) {
  const meta = [c.species, c.faction, c.age && (/\d$/.test(c.age) ? `${c.age}歳` : c.age)]
    .filter(Boolean)
    .join(" ／ ");
  return (
    <>
      <p className="text-[0.7rem] tracking-[0.3em] text-ink-muted">
        CHARACTER FILE&nbsp;&nbsp;No.{String(no).padStart(3, "0")}
      </p>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="heading-film heading-film-ink text-[clamp(2.2rem,4vw,3.4rem)] text-ink">{c.name}</h2>
        {c.nameKana && <span className="font-serif text-lg tracking-widest text-kana">{c.nameKana}</span>}
      </div>
      {meta && <p className="text-sm tracking-wide text-ink-muted">{meta}</p>}
      {c.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {c.tags.map((t, i) => (
            <Link
              key={t.id}
              href={`/?tags=${t.id}`}
              className="border-2 border-ink/80 bg-paper px-2.5 py-0.5 text-xs font-medium hover:border-ink"
              style={{ rotate: `${[1, -1, 0.6, -1.2][i % 4]}deg` }}
            >
              #{t.name}
            </Link>
          ))}
        </div>
      )}

      {tab === "profile" && (
        <>
          {c.personality && <Section title="性格">{c.personality}</Section>}
          {c.profile && <Section title="プロフィール">{c.profile}</Section>}
          {!c.personality && !c.profile && (
            <Section title="プロフィール">
              <span className="text-ink-muted">
                まだ書かれていません。「編集する」から性格やプロフィールを書き足せます。
              </span>
            </Section>
          )}
          {c.terms.length > 0 && (
            <Section title="関連用語">
              <span className="flex flex-wrap gap-x-4 gap-y-1 font-sans text-sm">
                {c.terms.map((t) => (
                  <Link
                    key={t.id}
                    href={`/terms/${t.id}`}
                    className="border-b-[1.5px] border-ink font-bold hover:text-ok"
                  >
                    {t.name} ›
                  </Link>
                ))}
              </span>
            </Section>
          )}
        </>
      )}

      {tab === "palette" && (
        <Section title="カラーパレット">
          {c.paletteColors.length === 0 ? (
            <span className="text-ink-muted">まだ色が登録されていません。</span>
          ) : (
            <span className="flex flex-wrap gap-3.5 pt-1">
              {c.paletteColors.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(p.hex).then(
                      () =>
                        onCopy?.(
                          `${p.hex}（${p.name ?? USAGE_LABEL[p.usage as PaletteUsage] ?? p.usage}）をコピーしました`,
                        ),
                      () =>
                        onCopy?.(`${p.hex}（${p.name ?? USAGE_LABEL[p.usage as PaletteUsage] ?? p.usage}）`),
                    );
                  }}
                  className="sticker-sm bg-paper-2 p-1.5 pb-2 text-left transition hover:-translate-y-0.5"
                  style={{ rotate: `${[1.5, -1.5, 1, -2][i % 4]}deg` }}
                >
                  <span className="block h-14 w-16" style={{ background: p.hex }} />
                  <span className="mt-1.5 block font-serif text-xs">
                    {p.name ?? USAGE_LABEL[p.usage as PaletteUsage] ?? p.usage}
                  </span>
                  <code className="text-[0.65rem] text-ink-muted">{p.hex}</code>
                </button>
              ))}
            </span>
          )}
          {onEditPalette && (
            <span className="mt-3 block">
              <button
                type="button"
                onClick={onEditPalette}
                className="font-sans text-sm font-bold text-ok hover:underline"
              >
                ＋ 色を編集する（絵から色をひろえます）
              </button>
            </span>
          )}
        </Section>
      )}

      {tab === "boards" && (
        <section className="mt-5 border-t border-ink/20 pt-4">
          <h3 className="mb-1.5 font-serif text-[0.95rem] font-semibold tracking-[0.24em]">参考資料</h3>
          <ReferenceBoards characterId={c.id} characterName={c.name} />
        </section>
      )}

      {tab === "history" && (
        <Section title="履歴">
          <span className="block font-sans text-sm leading-loose">
            登録日：{new Date(c.createdAt).toLocaleString("ja-JP", { dateStyle: "long", timeStyle: "short" })}
            <br />
            最終更新：
            {new Date(c.updatedAt).toLocaleString("ja-JP", { dateStyle: "long", timeStyle: "short" })}
          </span>
          <RecentHistory characterId={c.id} />
        </Section>
      )}
      <Folio n={no * 2 + 11} />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 border-t border-ink/20 pt-4">
      <h3 className="mb-1.5 font-serif text-[0.95rem] font-semibold tracking-[0.24em]">{title}</h3>
      <p className="prose-text text-[0.95rem] leading-loose whitespace-pre-wrap">{children}</p>
    </section>
  );
}

/** 履歴タブ：このキャラの最近の変更（5件）。押すと変更の中身（SC-61）へ */
function RecentHistory({ characterId }: { characterId: string }) {
  const [items, setItems] = useState<
    | {
        id: string;
        action: "create" | "update" | "delete" | "restore";
        changedFields: string[];
        changedAt: string;
      }[]
    | null
  >(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/v1/histories?targetId=${characterId}&perPage=5`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => alive && setItems(d.items))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [characterId]);
  const label = { create: "作成", update: "更新", delete: "削除", restore: "復元" } as const;
  if (items === null) return <span className="mt-3 block text-sm text-ink-muted">読み込んでいます…</span>;
  return (
    <span className="mt-3 block font-sans text-sm">
      {items.length === 0 ? (
        <span className="text-ink-muted">まだ履歴はありません</span>
      ) : (
        <span className="block divide-y divide-ink/10 border-y border-ink/20">
          {items.map((h) => (
            <Link key={h.id} href={`/histories/${h.id}`} className="flex gap-3 py-1.5 hover:bg-ink/5">
              <span className="w-24 shrink-0 text-ink-muted">
                {new Date(h.changedAt).toLocaleString("ja-JP", {
                  month: "numeric",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <span className="w-10 shrink-0 font-bold">{label[h.action]}</span>
              <span className="min-w-0 truncate">{h.changedFields.join("・")}</span>
            </Link>
          ))}
        </span>
      )}
      <Link
        href={`/histories?targetId=${characterId}`}
        className="mt-2 inline-block font-bold text-ok hover:underline"
      >
        このキャラの履歴をすべて見る ›
      </Link>
    </span>
  );
}
