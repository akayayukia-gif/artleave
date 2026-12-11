import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { isUuid } from "@/schemas/common";
import type { RelationshipCreateInput, RelationshipUpdateInput } from "@/schemas/relationship";
import { db } from "@/server/db";
import { ConflictError, InvalidInputError, NotFoundError } from "@/server/errors";
import { illustrationFileUrl } from "@/server/services/illustration-service";

// 相関図（F-07、API R01〜R05）。キャラを写真（ノード）、関係を糸（エッジ）として扱う。
// 写真の位置はキャラごとに1つ持つ。位置がないキャラは画面側で自動で並べる。

type Tx = Prisma.TransactionClient;

export type MapNode = {
  id: string;
  name: string;
  thumbnailUrl: string | null;
  position: { x: number; y: number } | null;
};

export type MapEdge = {
  id: string;
  from: string;
  to: string;
  relationType: string;
  label: string;
  isBidirectional: boolean;
  note: string | null;
};

const DUPLICATE = "同じ2人のあいだに、同じラベルの関係があります";

const edgeSelect = {
  id: true,
  fromCharacterId: true,
  toCharacterId: true,
  relationType: true,
  label: true,
  isBidirectional: true,
  note: true,
} satisfies Prisma.RelationshipSelect;

const toEdge = (r: Prisma.RelationshipGetPayload<{ select: typeof edgeSelect }>): MapEdge => ({
  id: r.id,
  from: r.fromCharacterId,
  to: r.toCharacterId,
  relationType: r.relationType,
  label: r.label,
  isBidirectional: r.isBidirectional,
  note: r.note,
});

/** R01 相関図。tagId を渡すと、そのタグのキャラと、そのキャラ同士の関係だけ */
export async function getRelationshipMap(
  userId: string,
  opts: { tagId?: string } = {},
): Promise<{ nodes: MapNode[]; edges: MapEdge[] }> {
  const tagId = opts.tagId && isUuid(opts.tagId) ? opts.tagId : undefined;
  const chars = await db.character.findMany({
    where: { userId, ...(tagId ? { tags: { some: { tagId } } } : {}) },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      mainIllustration: { select: { id: true, updatedAt: true } },
      nodePosition: { select: { posX: true, posY: true } },
    },
  });
  const ids = chars.map((c) => c.id);
  const rels = await db.relationship.findMany({
    where: { userId, fromCharacterId: { in: ids }, toCharacterId: { in: ids } },
    orderBy: { createdAt: "asc" },
    select: edgeSelect,
  });
  return {
    nodes: chars.map((c) => ({
      id: c.id,
      name: c.name,
      thumbnailUrl: c.mainIllustration
        ? illustrationFileUrl(c.mainIllustration.id, "thumb", c.mainIllustration.updatedAt)
        : null,
      position: c.nodePosition ? { x: c.nodePosition.posX, y: c.nodePosition.posY } : null,
    })),
    edges: rels.map(toEdge),
  };
}

async function checkCharacters(tx: Tx, userId: string, ids: string[]) {
  const n = await tx.character.count({ where: { id: { in: ids }, userId } });
  if (n !== new Set(ids).size) throw new InvalidInputError("characterId", "存在しないキャラが含まれています");
}

async function ownedRelationship(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw new NotFoundError("関係が見つかりません");
  const r = await tx.relationship.findFirst({ where: { id, userId }, select: { id: true } });
  if (!r) throw new NotFoundError("関係が見つかりません");
}

const isDuplicate = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** R02 関係の追加 */
export async function createRelationship(userId: string, input: RelationshipCreateInput): Promise<MapEdge> {
  try {
    return await db.$transaction(async (tx) => {
      await checkCharacters(tx, userId, [input.fromCharacterId, input.toCharacterId]);
      return toEdge(await tx.relationship.create({ data: { userId, ...input }, select: edgeSelect }));
    });
  } catch (e) {
    if (isDuplicate(e)) throw new ConflictError(DUPLICATE);
    throw e;
  }
}

/** R03 関係の更新 */
export async function updateRelationship(
  userId: string,
  id: string,
  input: RelationshipUpdateInput,
): Promise<MapEdge> {
  try {
    return await db.$transaction(async (tx) => {
      await ownedRelationship(tx, userId, id);
      return toEdge(await tx.relationship.update({ where: { id }, data: input, select: edgeSelect }));
    });
  } catch (e) {
    if (isDuplicate(e)) throw new ConflictError(DUPLICATE);
    throw e;
  }
}

/** R04 関係の削除 */
export async function deleteRelationship(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await ownedRelationship(tx, userId, id);
    await tx.relationship.delete({ where: { id } });
  });
}

/** R05 写真の位置をまとめて保存 */
export async function saveNodePositions(
  userId: string,
  items: { characterId: string; x: number; y: number }[],
): Promise<void> {
  await db.$transaction(async (tx) => {
    await checkCharacters(
      tx,
      userId,
      items.map((i) => i.characterId),
    );
    for (const { characterId, x, y } of items) {
      const posX = Math.round(x);
      const posY = Math.round(y);
      await tx.relationshipNodePosition.upsert({
        where: { characterId },
        create: { characterId, posX, posY },
        update: { posX, posY },
      });
    }
  });
}
