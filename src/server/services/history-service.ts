import "server-only";
import { diffChars } from "diff";
import type { Prisma } from "@/generated/prisma/client";
import { isUuid } from "@/schemas/common";
import { db } from "@/server/db";
import { ConflictError, NotFoundError } from "@/server/errors";
import { type HistoryTarget, recordHistory } from "@/server/services/history";
import { illustrationFileUrl } from "@/server/services/illustration-service";

// 変更履歴の閲覧と復元（F-13、API設計書 4.11 H01〜H03）。
// 記録は各サービスが history.ts の recordHistory で行い、ここでは読むことと戻すことを受け持つ。
// 履歴の中身（before_json／after_json）は、記録したときの「スナップショット」をそのまま持っている。

type Tx = Prisma.TransactionClient;
type Json = Record<string, unknown>;
type Action = "create" | "update" | "delete" | "restore";

/** 画面で扱う対象。いまは キャラ と 用語 */
export const VIEWABLE_TARGETS = ["character", "term"] as const;
export type ViewableTarget = (typeof VIEWABLE_TARGETS)[number];

// ---------- 項目の名前と見せ方 ----------

type FieldDef = { label: string; long?: boolean; kind?: "named" | "termRef" | "charRefs" | "image" };

const FIELDS: Record<ViewableTarget, Record<string, FieldDef>> = {
  character: {
    name: { label: "名前" },
    nameKana: { label: "よみ・別名" },
    age: { label: "年齢" },
    species: { label: "種族" },
    faction: { label: "所属・陣営" },
    personality: { label: "性格", long: true },
    profile: { label: "プロフィール", long: true },
    tags: { label: "タグ", kind: "named" },
    terms: { label: "関連用語", kind: "named" },
    mainIllustrationId: { label: "メインイラスト", kind: "image" },
  },
  term: {
    name: { label: "用語名" },
    description: { label: "説明", long: true },
    parentId: { label: "親の用語", kind: "termRef" },
    characterIds: { label: "関連キャラ", kind: "charRefs" },
  },
};

/** 並び順の変更などは画面に出さない（ドラッグのたびに出るとうるさいため） */
const HIDDEN: Record<ViewableTarget, string[]> = { character: [], term: ["sortOrder"] };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function changedFields(target: ViewableTarget, before: Json | null, after: Json | null): string[] {
  if (!before || !after) return [];
  return Object.keys(FIELDS[target]).filter((k) => !same(before[k], after[k]));
}

export type HistoryListItem = {
  id: string;
  targetType: ViewableTarget;
  targetId: string;
  targetLabel: string;
  action: Action;
  /** 変わった項目の表示名 */
  changedFields: string[];
  changedAt: Date;
  /** キャラなら今のメインイラスト（あれば）。絵で見分けられるように */
  thumbnailUrl: string | null;
};

export type HistoryQuery = {
  targetType?: ViewableTarget;
  targetId?: string;
  /** この日時より後の履歴だけ */
  since?: Date;
  page: number;
  perPage: number;
};

/** H01 一覧（新しい順） */
export async function listHistories(
  userId: string,
  q: HistoryQuery,
): Promise<{ items: HistoryListItem[]; page: number; perPage: number; total: number }> {
  const where: Prisma.ChangeHistoryWhereInput = {
    userId,
    targetType: q.targetType ?? { in: [...VIEWABLE_TARGETS] },
    ...(q.targetId && isUuid(q.targetId) ? { targetId: q.targetId } : {}),
    ...(q.since ? { changedAt: { gte: q.since } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.changeHistory.findMany({
      where,
      orderBy: [{ changedAt: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.perPage,
      take: q.perPage,
    }),
    db.changeHistory.count({ where }),
  ]);

  // 一覧に出るキャラの、今のメインイラスト
  const charIds = [...new Set(rows.filter((r) => r.targetType === "character").map((r) => r.targetId))];
  const chars = await db.character.findMany({
    where: { userId, id: { in: charIds } },
    select: { id: true, mainIllustration: { select: { id: true, updatedAt: true } } },
  });
  const thumbs = new Map(
    chars.map((c) => [
      c.id,
      c.mainIllustration
        ? illustrationFileUrl(c.mainIllustration.id, "thumb", c.mainIllustration.updatedAt)
        : null,
    ]),
  );

  return {
    items: rows.map((r) => {
      const target = r.targetType as ViewableTarget;
      return {
        id: r.id,
        targetType: target,
        targetId: r.targetId,
        targetLabel: r.targetLabel,
        action: r.action as Action,
        changedFields: changedFields(target, r.beforeJson as Json | null, r.afterJson as Json | null).map(
          (k) => FIELDS[target][k].label,
        ),
        changedAt: r.changedAt,
        thumbnailUrl: thumbs.get(r.targetId) ?? null,
      };
    }),
    page: q.page,
    perPage: q.perPage,
    total,
  };
}

// ---------- 差分 ----------

export type DiffSegment = { type: "equal" | "added" | "removed"; text: string };
export type FieldDiff = {
  field: string;
  label: string;
  before: string | null;
  after: string | null;
  /** 長文の項目だけ。文字単位の差分 */
  segments?: DiffSegment[];
};

export type HistoryDetail = HistoryListItem & {
  diff: FieldDiff[];
  /** 変わっていない項目の表示名（更新・復元のときだけ） */
  unchanged: string[];
  /** 戻せるかどうかと、戻せない理由 */
  canRestore: boolean;
  restoreNote: string | null;
  /** 対象が今もあるか */
  targetExists: boolean;
};

/** 項目の値を、画面に出す文字にする */
async function formatter(userId: string) {
  const [terms, chars] = await Promise.all([
    db.term.findMany({ where: { userId }, select: { id: true, name: true } }),
    db.character.findMany({ where: { userId }, select: { id: true, name: true } }),
  ]);
  const termName = new Map(terms.map((t) => [t.id, t.name]));
  const charName = new Map(chars.map((c) => [c.id, c.name]));
  return (def: FieldDef, v: unknown): string | null => {
    if (v === null || v === undefined || v === "") return null;
    switch (def.kind) {
      case "named":
        return (v as { name: string }[]).map((x) => x.name).join("、") || null;
      case "termRef":
        return termName.get(v as string) ?? "（今はない用語）";
      case "charRefs":
        return (v as string[]).map((id) => charName.get(id) ?? "（今はいないキャラ）").join("、") || null;
      case "image":
        return "設定あり";
      default:
        return String(v);
    }
  };
}

function segmentsOf(before: string | null, after: string | null): DiffSegment[] {
  return diffChars(before ?? "", after ?? "").map((p) => ({
    type: p.added ? "added" : p.removed ? "removed" : "equal",
    text: p.value,
  }));
}

/** H02 詳細（差分） */
export async function getHistory(userId: string, id: string): Promise<HistoryDetail> {
  if (!isUuid(id)) throw new NotFoundError("履歴が見つかりません");
  const r = await db.changeHistory.findFirst({
    where: { id, userId, targetType: { in: [...VIEWABLE_TARGETS] } },
  });
  if (!r) throw new NotFoundError("履歴が見つかりません");
  const target = r.targetType as ViewableTarget;
  const before = r.beforeJson as Json | null;
  const after = r.afterJson as Json | null;
  // 削除から作り直した「復元」は、作成と同じように見せる
  const action: Action = r.action === "restore" && !before ? "create" : (r.action as Action);
  const fmt = await formatter(userId);
  const defs = FIELDS[target];

  // 作成は「作成後の内容」、削除は「削除前の内容」、更新・復元は変わった項目だけ
  const keys =
    action === "create"
      ? Object.keys(defs).filter((k) => fmt(defs[k], after?.[k]) !== null)
      : action === "delete"
        ? Object.keys(defs).filter((k) => fmt(defs[k], before?.[k]) !== null)
        : changedFields(target, before, after);
  const diff: FieldDiff[] = keys.map((k) => {
    const b = action === "create" ? null : fmt(defs[k], before?.[k]);
    const a = action === "delete" ? null : fmt(defs[k], after?.[k]);
    return {
      field: k,
      label: defs[k].label,
      before: b,
      after: a,
      ...(defs[k].long && action !== "create" && action !== "delete" ? { segments: segmentsOf(b, a) } : {}),
    };
  });
  const unchanged =
    action === "update" || action === "restore"
      ? Object.keys(defs)
          .filter((k) => !keys.includes(k) && !HIDDEN[target].includes(k))
          .map((k) => defs[k].label)
      : [];

  const exists =
    target === "character"
      ? (await db.character.count({ where: { id: r.targetId, userId } })) > 0
      : (await db.term.count({ where: { id: r.targetId, userId } })) > 0;
  const thumb =
    target === "character" && exists
      ? await db.character
          .findUnique({
            where: { id: r.targetId },
            select: { mainIllustration: { select: { id: true, updatedAt: true } } },
          })
          .then((c) =>
            c?.mainIllustration
              ? illustrationFileUrl(c.mainIllustration.id, "thumb", c.mainIllustration.updatedAt)
              : null,
          )
      : null;

  const { canRestore, note } = restoreAvailability(action, exists);
  return {
    id: r.id,
    targetType: target,
    targetId: r.targetId,
    targetLabel: r.targetLabel,
    action: r.action as Action,
    changedFields: changedFields(target, before, after).map((k) => defs[k].label),
    changedAt: r.changedAt,
    thumbnailUrl: thumb,
    diff,
    unchanged,
    canRestore,
    restoreNote: note,
    targetExists: exists,
  };
}

function restoreAvailability(action: Action, exists: boolean): { canRestore: boolean; note: string | null } {
  if (action === "create")
    return {
      canRestore: false,
      note: "作成の前には戻せません（消したいときは、それぞれの画面から削除してください）",
    };
  if (action === "delete") {
    return exists
      ? { canRestore: false, note: "すでに戻されています" }
      : { canRestore: true, note: "削除前の内容で作り直します。イラストの画像は戻りません" };
  }
  return exists
    ? { canRestore: true, note: null }
    : { canRestore: false, note: "削除されているため戻せません。削除の履歴から戻してください" };
}

// ---------- 復元 ----------

type CharacterSnap = {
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
  paletteColors?: { name: string | null; hex: string; usage: string }[];
  mannequin?: {
    heightCm: number;
    headRatio: number;
    bodyType: string;
    skinColor: string;
    poseId: string;
  } | null;
};

type TermSnap = {
  name: string;
  description: string | null;
  parentId: string | null;
  sortOrder: number;
  characterIds: string[];
};

/** 戻す先で使うタグ・用語・キャラが、今も自分のものとしてあるか確かめる */
async function requireAll(
  tx: Tx,
  kind: "tag" | "term" | "character",
  userId: string,
  refs: { id: string; name?: string }[],
) {
  if (refs.length === 0) return;
  const ids = refs.map((r) => r.id);
  const found =
    kind === "tag"
      ? await tx.tag.findMany({ where: { userId, id: { in: ids } }, select: { id: true } })
      : kind === "term"
        ? await tx.term.findMany({ where: { userId, id: { in: ids } }, select: { id: true } })
        : await tx.character.findMany({ where: { userId, id: { in: ids } }, select: { id: true } });
  const have = new Set(found.map((f) => f.id));
  const missing = refs.filter((r) => !have.has(r.id));
  if (missing.length) {
    const what = { tag: "タグ", term: "用語", character: "キャラ" }[kind];
    const names = missing.map((m) => (m.name ? `「${m.name}」` : "")).join("");
    throw new ConflictError(`当時の${what}${names}がもう無いため戻せません`);
  }
}

async function currentCharacterSnap(tx: Tx, id: string): Promise<CharacterSnap> {
  const c = await tx.character.findUniqueOrThrow({
    where: { id },
    include: {
      tags: { select: { tag: { select: { id: true, name: true } } } },
      terms: { select: { term: { select: { id: true, name: true } } } },
    },
  });
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ja");
  return {
    name: c.name,
    nameKana: c.nameKana,
    personality: c.personality,
    age: c.age,
    species: c.species,
    faction: c.faction,
    profile: c.profile,
    mainIllustrationId: c.mainIllustrationId,
    tags: c.tags.map((t) => t.tag).sort(byName),
    terms: c.terms.map((t) => t.term).sort(byName),
  };
}

async function restoreCharacter(
  tx: Tx,
  userId: string,
  targetId: string,
  action: Action,
  snap: CharacterSnap,
) {
  await requireAll(tx, "tag", userId, snap.tags);
  await requireAll(tx, "term", userId, snap.terms);
  const scalars = {
    name: snap.name,
    nameKana: snap.nameKana,
    personality: snap.personality,
    age: snap.age,
    species: snap.species,
    faction: snap.faction,
    profile: snap.profile,
  };

  if (action === "delete") {
    // 同じIDで作り直す。イラストの画像は消えているので戻らない
    const poseOk = snap.mannequin
      ? (await tx.pose.count({ where: { id: snap.mannequin.poseId } })) > 0
      : false;
    await tx.character.create({
      data: {
        id: targetId,
        userId,
        ...scalars,
        tags: { create: snap.tags.map((t) => ({ tagId: t.id })) },
        terms: { create: snap.terms.map((t) => ({ termId: t.id })) },
        paletteColors: {
          create: (snap.paletteColors ?? []).map((p, i) => ({
            name: p.name,
            hex: p.hex,
            usage: p.usage,
            sortOrder: i,
          })),
        },
        ...(snap.mannequin && poseOk ? { mannequin: { create: snap.mannequin } } : {}),
      },
    });
    return { before: null, after: await currentCharacterSnap(tx, targetId) };
  }

  const before = await currentCharacterSnap(tx, targetId);
  // メインイラストは、そのイラストが今もこのキャラにあるときだけ戻す
  const mainOk =
    snap.mainIllustrationId === null ||
    (await tx.illustration.count({ where: { id: snap.mainIllustrationId, characterId: targetId } })) > 0;
  await tx.character.update({
    where: { id: targetId },
    data: {
      ...scalars,
      ...(mainOk ? { mainIllustrationId: snap.mainIllustrationId } : {}),
      tags: { deleteMany: {}, create: snap.tags.map((t) => ({ tagId: t.id })) },
      terms: { deleteMany: {}, create: snap.terms.map((t) => ({ termId: t.id })) },
    },
  });
  return { before, after: await currentCharacterSnap(tx, targetId) };
}

async function currentTermSnap(tx: Tx, id: string): Promise<TermSnap> {
  const t = await tx.term.findUniqueOrThrow({
    where: { id },
    include: { characters: { select: { characterId: true } } },
  });
  return {
    name: t.name,
    description: t.description,
    parentId: t.parentId,
    sortOrder: t.sortOrder,
    characterIds: t.characters.map((c) => c.characterId).sort(),
  };
}

async function restoreTerm(tx: Tx, userId: string, targetId: string, action: Action, snap: TermSnap) {
  if (snap.parentId) {
    const p = await tx.term.findFirst({ where: { id: snap.parentId, userId }, select: { id: true } });
    if (!p) throw new ConflictError("当時の親の用語がもう無いため戻せません");
    // 戻した結果、自分の下の階層が親になる（循環）なら戻せない
    for (let cur: string | null = snap.parentId; cur; ) {
      if (cur === targetId) throw new ConflictError("今の階層では、親子が入れ替わってしまうため戻せません");
      cur = (await tx.term.findUnique({ where: { id: cur }, select: { parentId: true } }))?.parentId ?? null;
    }
  }
  await requireAll(
    tx,
    "character",
    userId,
    snap.characterIds.map((id) => ({ id })),
  );

  const data = { name: snap.name, description: snap.description, sortOrder: snap.sortOrder };
  if (action === "delete") {
    await tx.term.create({
      data: {
        id: targetId,
        userId,
        ...data,
        parentId: snap.parentId,
        characters: { create: snap.characterIds.map((characterId) => ({ characterId })) },
      },
    });
    return { before: null, after: await currentTermSnap(tx, targetId) };
  }
  const before = await currentTermSnap(tx, targetId);
  await tx.term.update({
    where: { id: targetId },
    data: {
      ...data,
      parent: snap.parentId ? { connect: { id: snap.parentId } } : { disconnect: true },
      characters: { deleteMany: {}, create: snap.characterIds.map((characterId) => ({ characterId })) },
    },
  });
  return { before, after: await currentTermSnap(tx, targetId) };
}

/**
 * H03 この変更の前の状態に戻す。削除の履歴なら、削除前の内容で同じIDのまま作り直す。
 * 戻したことも action=restore の履歴として残す。必要なタグ・用語・キャラが欠けていれば 409。
 */
export async function restoreHistory(
  userId: string,
  id: string,
): Promise<{ targetType: ViewableTarget; targetId: string }> {
  return db.$transaction(async (tx) => {
    if (!isUuid(id)) throw new NotFoundError("履歴が見つかりません");
    const r = await tx.changeHistory.findFirst({
      where: { id, userId, targetType: { in: [...VIEWABLE_TARGETS] } },
    });
    if (!r) throw new NotFoundError("履歴が見つかりません");
    const target = r.targetType as ViewableTarget;
    const action: Action = r.action === "restore" && !r.beforeJson ? "create" : (r.action as Action);
    const exists =
      target === "character"
        ? (await tx.character.count({ where: { id: r.targetId, userId } })) > 0
        : (await tx.term.count({ where: { id: r.targetId, userId } })) > 0;
    const { canRestore, note } = restoreAvailability(action, exists);
    if (!canRestore || !r.beforeJson) throw new ConflictError(note ?? "この履歴からは戻せません");

    const result =
      target === "character"
        ? await restoreCharacter(tx, userId, r.targetId, action, r.beforeJson as unknown as CharacterSnap)
        : await restoreTerm(tx, userId, r.targetId, action, r.beforeJson as unknown as TermSnap);

    if (target === "term" && result.after) {
      // 並び順を、同じ親の中で詰め直す
      const siblings = await tx.term.findMany({
        where: { userId, parentId: (result.after as TermSnap).parentId },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, sortOrder: true },
      });
      for (const [i, s] of siblings.entries()) {
        if (s.sortOrder !== i) await tx.term.update({ where: { id: s.id }, data: { sortOrder: i } });
      }
    }

    await recordHistory(tx, {
      userId,
      targetType: target as HistoryTarget,
      targetId: r.targetId,
      targetLabel: (result.after as { name: string }).name,
      action: "restore",
      before: (result.before as Prisma.InputJsonValue | null) ?? null,
      after: result.after as unknown as Prisma.InputJsonValue,
    });
    return { targetType: target, targetId: r.targetId };
  });
}
