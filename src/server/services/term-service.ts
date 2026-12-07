import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { isUuid } from "@/schemas/common";
import type { TermCreateInput, TermUpdateInput } from "@/schemas/term";
import { db } from "@/server/db";
import { ConflictError, InvalidInputError, NotFoundError } from "@/server/errors";
import { recordHistory } from "@/server/services/history";
import { illustrationFileUrl } from "@/server/services/illustration-service";

// 用語（世界観・用語集）の業務ロジック（F-05、API設計書 4.4 W01〜W05）。
// 用語は親子でツリーになる。他ユーザーの用語は「存在しない」として扱う。

type Tx = Prisma.TransactionClient;

export type TermNode = {
  id: string;
  name: string;
  sortOrder: number;
  characterCount: number;
  children: TermNode[];
};

export type TermCharacter = {
  id: string;
  name: string;
  species: string | null;
  faction: string | null;
  thumbnailUrl: string | null;
};

export type TermDetail = {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  sortOrder: number;
  /** 祖先（一番上から親まで）。パンくずに使う */
  ancestors: { id: string; name: string }[];
  children: { id: string; name: string }[];
  characters: TermCharacter[];
  episodes: { id: string; title: string }[];
  createdAt: Date;
  updatedAt: Date;
};

const NOT_FOUND = "用語が見つかりません";
const HAS_CHILDREN = "下の階層に用語があるため削除できません";

const byOrder = (a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "ja");

async function flatTerms(tx: Tx, userId: string) {
  return tx.term.findMany({
    where: { userId },
    select: {
      id: true,
      name: true,
      parentId: true,
      sortOrder: true,
      _count: { select: { characters: true } },
    },
  });
}

async function owned(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw new NotFoundError(NOT_FOUND);
  const t = await tx.term.findFirst({
    where: { id, userId },
    include: { characters: { select: { characterId: true } } },
  });
  if (!t) throw new NotFoundError(NOT_FOUND);
  return t;
}

async function ownedParent(tx: Tx, userId: string, parentId: string | null) {
  if (!parentId) return;
  const p = await tx.term.findFirst({ where: { id: parentId, userId }, select: { id: true } });
  if (!p) throw new InvalidInputError("parentId", "親の用語が見つかりません");
}

async function ownedCharacterIds(tx: Tx, userId: string, ids: string[]) {
  if (ids.length === 0) return;
  const n = await tx.character.count({ where: { userId, id: { in: ids } } });
  if (n !== ids.length) throw new InvalidInputError("characterIds", "存在しないキャラクターが含まれています");
}

/** 同じ親の中で、指定の用語を position に置き、0,1,2… に詰め直す */
async function placeAmongSiblings(
  tx: Tx,
  userId: string,
  parentId: string | null,
  id: string,
  position?: number,
) {
  const siblings = await tx.term.findMany({
    where: { userId, parentId },
    select: { id: true, name: true, sortOrder: true },
  });
  const ordered = siblings
    .filter((s) => s.id !== id)
    .sort(byOrder)
    .map((s) => s.id);
  ordered.splice(position === undefined ? ordered.length : Math.min(position, ordered.length), 0, id);
  for (const [i, sid] of ordered.entries()) {
    if (siblings.find((s) => s.id === sid)?.sortOrder !== i) {
      await tx.term.update({ where: { id: sid }, data: { sortOrder: i } });
    }
  }
}

function snapshot(
  t: { name: string; description: string | null; parentId: string | null; sortOrder: number },
  characterIds: string[],
) {
  return {
    name: t.name,
    description: t.description,
    parentId: t.parentId,
    sortOrder: t.sortOrder,
    characterIds: [...characterIds].sort(),
  };
}

// ---------- 公開する処理 ----------

/** W01 ツリー。同じ階層は並び順・名前の順 */
export async function listTermTree(userId: string): Promise<{ items: TermNode[]; total: number }> {
  const rows = await flatTerms(db, userId);
  const nodes = new Map<string, TermNode & { parentId: string | null }>();
  for (const r of rows) {
    nodes.set(r.id, {
      id: r.id,
      name: r.name,
      sortOrder: r.sortOrder,
      characterCount: r._count.characters,
      parentId: r.parentId,
      children: [],
    });
  }
  const roots: TermNode[] = [];
  for (const n of nodes.values()) {
    const parent = n.parentId ? nodes.get(n.parentId) : undefined;
    (parent ? parent.children : roots).push(n);
  }
  const strip = (list: TermNode[]): TermNode[] =>
    list.sort(byOrder).map(({ id, name, sortOrder, characterCount, children }) => ({
      id,
      name,
      sortOrder,
      characterCount,
      children: strip(children),
    }));
  return { items: strip(roots), total: rows.length };
}

/** W03 詳細。パンくず用の祖先、下の階層、関連キャラ（絵つき）、関連エピソード */
export async function getTerm(userId: string, id: string): Promise<TermDetail> {
  if (!isUuid(id)) throw new NotFoundError(NOT_FOUND);
  const t = await db.term.findFirst({
    where: { id, userId },
    include: {
      children: { select: { id: true, name: true, sortOrder: true } },
      characters: {
        select: {
          character: {
            select: {
              id: true,
              name: true,
              species: true,
              faction: true,
              mainIllustration: { select: { id: true, updatedAt: true } },
            },
          },
        },
      },
      episodes: { select: { episode: { select: { id: true, title: true, storyOrder: true } } } },
    },
  });
  if (!t) throw new NotFoundError(NOT_FOUND);

  const flat = await flatTerms(db, userId);
  const byId = new Map(flat.map((r) => [r.id, r]));
  const ancestors: { id: string; name: string }[] = [];
  for (
    let p = t.parentId ? byId.get(t.parentId) : undefined;
    p;
    p = p.parentId ? byId.get(p.parentId) : undefined
  ) {
    ancestors.unshift({ id: p.id, name: p.name });
    if (ancestors.length > 100) break; // 念のため（循環は作らせないが、無限ループを避ける）
  }

  return {
    id: t.id,
    name: t.name,
    description: t.description,
    parentId: t.parentId,
    sortOrder: t.sortOrder,
    ancestors,
    children: [...t.children].sort(byOrder).map(({ id, name }) => ({ id, name })),
    characters: t.characters
      .map(({ character: c }) => ({
        id: c.id,
        name: c.name,
        species: c.species,
        faction: c.faction,
        thumbnailUrl: c.mainIllustration
          ? illustrationFileUrl(c.mainIllustration.id, "thumb", c.mainIllustration.updatedAt)
          : null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "ja")),
    episodes: t.episodes
      .map((e) => e.episode)
      .sort((a, b) => (a.storyOrder ?? Number.MAX_SAFE_INTEGER) - (b.storyOrder ?? Number.MAX_SAFE_INTEGER))
      .map(({ id, title }) => ({ id, title })),
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

/** W02 作成。並び順を省略したら、同じ親の一番後ろ */
export async function createTerm(userId: string, input: TermCreateInput): Promise<TermDetail> {
  const id = await db.$transaction(async (tx) => {
    await ownedParent(tx, userId, input.parentId);
    await ownedCharacterIds(tx, userId, input.characterIds);
    const created = await tx.term.create({
      data: {
        userId,
        name: input.name,
        description: input.description,
        parentId: input.parentId,
        sortOrder: 2147483647, // いったん最後に置き、下で詰め直す
        characters: { create: input.characterIds.map((characterId) => ({ characterId })) },
      },
    });
    await placeAmongSiblings(tx, userId, input.parentId, created.id, input.sortOrder);
    const fresh = await tx.term.findUniqueOrThrow({ where: { id: created.id } });
    await recordHistory(tx, {
      userId,
      targetType: "term",
      targetId: created.id,
      targetLabel: created.name,
      action: "create",
      after: snapshot(fresh, input.characterIds),
    });
    return created.id;
  });
  return getTerm(userId, id);
}

/** W04 更新。親を変えるときは、自分自身や自分の下の階層を親にできない（循環を防ぐ） */
export async function updateTerm(userId: string, id: string, input: TermUpdateInput): Promise<TermDetail> {
  await db.$transaction(async (tx) => {
    const current = await owned(tx, userId, id);
    const beforeChars = current.characters.map((c) => c.characterId);
    const before = snapshot(current, beforeChars);

    const parentChanged = input.parentId !== undefined && input.parentId !== current.parentId;
    if (parentChanged && input.parentId) {
      await ownedParent(tx, userId, input.parentId);
      // 新しい親から上へたどって、自分に行き着いたら循環
      const flat = await flatTerms(tx, userId);
      const byId = new Map(flat.map((r) => [r.id, r]));
      for (let p: string | null = input.parentId; p; p = byId.get(p)?.parentId ?? null) {
        if (p === id) throw new InvalidInputError("parentId", "自分自身や下の階層の用語は、親にできません");
      }
    }
    if (input.characterIds) await ownedCharacterIds(tx, userId, input.characterIds);

    const data: Prisma.TermUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = input.description;
    if (parentChanged)
      data.parent = input.parentId ? { connect: { id: input.parentId } } : { disconnect: true };
    if (input.characterIds) {
      data.characters = {
        deleteMany: {},
        create: input.characterIds.map((characterId) => ({ characterId })),
      };
    }
    if (Object.keys(data).length) await tx.term.update({ where: { id }, data });

    const newParent = parentChanged ? (input.parentId ?? null) : current.parentId;
    if (parentChanged || input.sortOrder !== undefined) {
      await placeAmongSiblings(tx, userId, newParent, id, input.sortOrder);
      // 元の親の兄弟も詰め直す
      if (parentChanged) {
        const rest = await tx.term.findMany({
          where: { userId, parentId: current.parentId },
          select: { id: true, name: true, sortOrder: true },
        });
        for (const [i, s] of rest.sort(byOrder).entries()) {
          if (s.sortOrder !== i) await tx.term.update({ where: { id: s.id }, data: { sortOrder: i } });
        }
      }
    }

    const fresh = await tx.term.findUniqueOrThrow({ where: { id } });
    const after = snapshot(fresh, input.characterIds ?? beforeChars);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      await recordHistory(tx, {
        userId,
        targetType: "term",
        targetId: id,
        targetLabel: fresh.name,
        action: "update",
        before,
        after,
      });
    }
  });
  return getTerm(userId, id);
}

/** W05 削除。下の階層に用語があれば 409。キャラ・エピソードとの紐づけは外れる */
export async function deleteTerm(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const current = await owned(tx, userId, id);
    const childCount = await tx.term.count({ where: { parentId: id } });
    if (childCount > 0) throw new ConflictError(HAS_CHILDREN);
    await tx.term.delete({ where: { id } });
    const rest = await tx.term.findMany({
      where: { userId, parentId: current.parentId },
      select: { id: true, name: true, sortOrder: true },
    });
    for (const [i, s] of rest.sort(byOrder).entries()) {
      if (s.sortOrder !== i) await tx.term.update({ where: { id: s.id }, data: { sortOrder: i } });
    }
    await recordHistory(tx, {
      userId,
      targetType: "term",
      targetId: id,
      targetLabel: current.name,
      action: "delete",
      before: snapshot(
        current,
        current.characters.map((c) => c.characterId),
      ),
    });
  });
}

/** 用語を選ぶ画面（キャラ編集・用語の親選び）向けの、階層の深さつき一覧 */
export async function listTermOptions(
  userId: string,
): Promise<{ id: string; name: string; depth: number }[]> {
  const { items } = await listTermTree(userId);
  const out: { id: string; name: string; depth: number }[] = [];
  const walk = (list: TermNode[], depth: number) => {
    for (const n of list) {
      out.push({ id: n.id, name: n.name, depth });
      walk(n.children, depth + 1);
    }
  };
  walk(items, 0);
  return out;
}
