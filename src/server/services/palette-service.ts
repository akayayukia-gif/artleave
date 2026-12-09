import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { isUuid } from "@/schemas/common";
import {
  MAX_PALETTE_COLORS,
  type PaletteColorCreateInput,
  type PaletteColorUpdateInput,
} from "@/schemas/palette";
import { db } from "@/server/db";
import { InvalidInputError, NotFoundError } from "@/server/errors";

// カラーパレット（F-10、API P01〜P05）。色はキャラごとに並び順つきで持つ。

type Tx = Prisma.TransactionClient;

export type PaletteColor = { id: string; name: string | null; hex: string; usage: string; sortOrder: number };

const select = {
  id: true,
  name: true,
  hex: true,
  usage: true,
  sortOrder: true,
} satisfies Prisma.PaletteColorSelect;

async function ownedCharacter(tx: Tx, userId: string, characterId: string) {
  if (!isUuid(characterId)) throw new NotFoundError("キャラクターが見つかりません");
  const c = await tx.character.findFirst({ where: { id: characterId, userId }, select: { id: true } });
  if (!c) throw new NotFoundError("キャラクターが見つかりません");
}

async function ownedColor(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw new NotFoundError("色が見つかりません");
  const p = await tx.paletteColor.findFirst({
    where: { id, character: { userId } },
    select: { id: true, characterId: true },
  });
  if (!p) throw new NotFoundError("色が見つかりません");
  return p;
}

/** キャラの更新日時を進める（図鑑の並びに反映） */
const touch = (tx: Tx, characterId: string) =>
  tx.character.update({ where: { id: characterId }, data: { updatedAt: new Date() } });

export async function listPalette(userId: string, characterId: string): Promise<PaletteColor[]> {
  await ownedCharacter(db, userId, characterId);
  return db.paletteColor.findMany({ where: { characterId }, orderBy: { sortOrder: "asc" }, select });
}

/** 色を足す（いちばん後ろに） */
export async function addPaletteColor(
  userId: string,
  characterId: string,
  input: PaletteColorCreateInput,
): Promise<PaletteColor> {
  return db.$transaction(async (tx) => {
    await ownedCharacter(tx, userId, characterId);
    const count = await tx.paletteColor.count({ where: { characterId } });
    if (count >= MAX_PALETTE_COLORS) {
      throw new InvalidInputError("hex", `色は${MAX_PALETTE_COLORS}色まで登録できます`);
    }
    const last = await tx.paletteColor.aggregate({ where: { characterId }, _max: { sortOrder: true } });
    const created = await tx.paletteColor.create({
      data: { characterId, ...input, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      select,
    });
    await touch(tx, characterId);
    return created;
  });
}

export async function updatePaletteColor(
  userId: string,
  id: string,
  input: PaletteColorUpdateInput,
): Promise<PaletteColor> {
  return db.$transaction(async (tx) => {
    const p = await ownedColor(tx, userId, id);
    const updated = await tx.paletteColor.update({ where: { id }, data: input, select });
    await touch(tx, p.characterId);
    return updated;
  });
}

export async function deletePaletteColor(userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const p = await ownedColor(tx, userId, id);
    await tx.paletteColor.delete({ where: { id } });
    await touch(tx, p.characterId);
  });
}

/** 並び順の一括更新。ids はそのキャラの色をすべて、新しい順番で並べたもの */
export async function reorderPalette(
  userId: string,
  characterId: string,
  ids: string[],
): Promise<PaletteColor[]> {
  return db.$transaction(async (tx) => {
    await ownedCharacter(tx, userId, characterId);
    const current = await tx.paletteColor.findMany({ where: { characterId }, select: { id: true } });
    const known = new Set(current.map((c) => c.id));
    if (ids.length !== known.size || ids.some((id) => !known.has(id))) {
      throw new InvalidInputError("ids", "このキャラの色をすべて、1回ずつ指定してください");
    }
    for (const [i, id] of ids.entries())
      await tx.paletteColor.update({ where: { id }, data: { sortOrder: i } });
    await touch(tx, characterId);
    return tx.paletteColor.findMany({ where: { characterId }, orderBy: { sortOrder: "asc" }, select });
  });
}
