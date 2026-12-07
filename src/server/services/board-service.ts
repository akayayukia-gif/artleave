import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import type {
  BoardCreateInput,
  BoardItemCreateInput,
  BoardItemUpdateInput,
  BoardUpdateInput,
} from "@/schemas/board";
import { isUuid } from "@/schemas/common";
import { db } from "@/server/db";
import { FileRejectedError, InvalidInputError, NotFoundError } from "@/server/errors";
import { convertImage, detectImageType, MAX_FILE_SIZE, MAX_FILES } from "@/server/image";
import { illustrationFileUrl } from "@/server/services/illustration-service";
import { boardItemDir, removeFiles, resolveUploadPath, writeUpload } from "@/server/storage";

// 資料ボード（F-11）：参考資料の画像・付箋・リンクを、ボードの上に自由に置く。
// ボードはキャラをまたいで使え、キャラと多対多で紐づける。他ユーザーのボードは「存在しない」として扱う。

type Tx = Prisma.TransactionClient;

export type BoardItemKind = "image" | "note" | "link";

export type BoardItem = {
  id: string;
  kind: BoardItemKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z: number;
  color: string | null;
  text: string | null;
  url: string | null;
  title: string | null;
  /** 画像のときだけ */
  thumbUrl: string | null;
  displayUrl: string | null;
};

export type BoardCharacterPick = { id: string; name: string; thumbnailUrl: string | null };

export type BoardSummary = {
  id: string;
  name: string;
  updatedAt: Date;
  counts: Record<BoardItemKind, number>;
  characters: BoardCharacterPick[];
  /** 一覧の縮小表示用。すべての貼りもの（重なり順） */
  preview: BoardItem[];
};

export type BoardDetail = BoardSummary & { items: BoardItem[] };

/** 画像の URL。画像は差し替えないので、動かしても URL が変わらないよう作成日時を付ける */
export function boardItemFileUrl(id: string, size: "thumb" | "display", createdAt: Date) {
  return `/api/v1/board-items/${id}/file?size=${size}&v=${createdAt.getTime()}`;
}

const itemSelect = {
  id: true,
  kind: true,
  x: true,
  y: true,
  width: true,
  height: true,
  rotation: true,
  z: true,
  color: true,
  text: true,
  url: true,
  title: true,
  thumbPath: true,
  createdAt: true,
} satisfies Prisma.BoardItemSelect;

type ItemRow = Prisma.BoardItemGetPayload<{ select: typeof itemSelect }>;

function toItem({ thumbPath, createdAt, ...r }: ItemRow): BoardItem {
  const isImage = r.kind === "image" && thumbPath !== null;
  return {
    ...r,
    kind: r.kind as BoardItemKind,
    thumbUrl: isImage ? boardItemFileUrl(r.id, "thumb", createdAt) : null,
    displayUrl: isImage ? boardItemFileUrl(r.id, "display", createdAt) : null,
  };
}

const boardSelect = {
  id: true,
  name: true,
  updatedAt: true,
  items: { orderBy: [{ z: "asc" }, { createdAt: "asc" }], select: itemSelect },
  characters: {
    orderBy: { createdAt: "asc" },
    select: {
      character: {
        select: { id: true, name: true, mainIllustration: { select: { id: true, updatedAt: true } } },
      },
    },
  },
} satisfies Prisma.BoardSelect;

type BoardRow = Prisma.BoardGetPayload<{ select: typeof boardSelect }>;

function toDetail(b: BoardRow): BoardDetail {
  const items = b.items.map(toItem);
  const counts = { image: 0, note: 0, link: 0 } satisfies Record<BoardItemKind, number>;
  for (const i of items) counts[i.kind] += 1;
  return {
    id: b.id,
    name: b.name,
    updatedAt: b.updatedAt,
    counts,
    characters: b.characters.map(({ character: c }) => ({
      id: c.id,
      name: c.name,
      thumbnailUrl: c.mainIllustration
        ? illustrationFileUrl(c.mainIllustration.id, "thumb", c.mainIllustration.updatedAt)
        : null,
    })),
    preview: items,
    items,
  };
}

async function ownedBoard(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw new NotFoundError("ボードが見つかりません");
  const b = await tx.board.findFirst({ where: { id, userId }, select: { id: true } });
  if (!b) throw new NotFoundError("ボードが見つかりません");
  return b;
}

async function ownedItem(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw new NotFoundError("貼ったものが見つかりません");
  const i = await tx.boardItem.findFirst({
    where: { id, board: { userId } },
    select: { id: true, boardId: true, kind: true, displayPath: true, thumbPath: true, updatedAt: true },
  });
  if (!i) throw new NotFoundError("貼ったものが見つかりません");
  return i;
}

/** 指定されたキャラがすべて自分のものか確かめる */
async function checkCharacters(tx: Tx, userId: string, ids: string[]) {
  if (ids.length === 0) return;
  const n = await tx.character.count({ where: { id: { in: ids }, userId } });
  if (n !== ids.length) throw new InvalidInputError("characterIds", "存在しないキャラが含まれています");
}

/** 貼りものを変えたらボードの更新日時も進める（一覧を新しい順に並べるため） */
const touch = (tx: Tx, boardId: string) =>
  tx.board.update({ where: { id: boardId }, data: { updatedAt: new Date() } });

async function nextZ(tx: Tx, boardId: string) {
  const last = await tx.boardItem.aggregate({ where: { boardId }, _max: { z: true } });
  return (last._max.z ?? 0) + 1;
}

// ---------- ボード ----------

/** 一覧（更新が新しい順）。characterId を渡すと、そのキャラに紐づくボードだけ */
export async function listBoards(userId: string, characterId?: string): Promise<BoardSummary[]> {
  if (characterId !== undefined && !isUuid(characterId)) return [];
  const rows = await db.board.findMany({
    where: { userId, ...(characterId ? { characters: { some: { characterId } } } : {}) },
    orderBy: { updatedAt: "desc" },
    select: boardSelect,
  });
  return rows.map((r) => {
    const { items: _items, ...summary } = toDetail(r);
    return summary;
  });
}

export async function getBoard(userId: string, id: string): Promise<BoardDetail> {
  await ownedBoard(db, userId, id);
  return toDetail(await db.board.findUniqueOrThrow({ where: { id }, select: boardSelect }));
}

export async function createBoard(userId: string, input: BoardCreateInput): Promise<BoardDetail> {
  const id = await db.$transaction(async (tx) => {
    await checkCharacters(tx, userId, input.characterIds);
    const b = await tx.board.create({
      data: {
        userId,
        name: input.name,
        characters: { create: input.characterIds.map((characterId) => ({ characterId })) },
      },
      select: { id: true },
    });
    return b.id;
  });
  return getBoard(userId, id);
}

export async function updateBoard(userId: string, id: string, input: BoardUpdateInput): Promise<BoardDetail> {
  await db.$transaction(async (tx) => {
    await ownedBoard(tx, userId, id);
    if (input.characterIds) {
      await checkCharacters(tx, userId, input.characterIds);
      await tx.boardCharacter.deleteMany({ where: { boardId: id } });
      await tx.boardCharacter.createMany({
        data: input.characterIds.map((characterId) => ({ boardId: id, characterId })),
      });
    }
    await tx.board.update({
      where: { id },
      data: { ...(input.name !== undefined ? { name: input.name } : {}), updatedAt: new Date() },
    });
  });
  return getBoard(userId, id);
}

/** 1人のキャラをボードに紐づける／外す（本の「参考資料」タブから） */
export async function linkCharacter(userId: string, boardId: string, characterId: string, linked: boolean) {
  await db.$transaction(async (tx) => {
    await ownedBoard(tx, userId, boardId);
    await checkCharacters(tx, userId, [characterId]);
    if (linked) {
      await tx.boardCharacter.upsert({
        where: { boardId_characterId: { boardId, characterId } },
        create: { boardId, characterId },
        update: {},
      });
    } else {
      await tx.boardCharacter.deleteMany({ where: { boardId, characterId } });
    }
  });
}

/** ボードを削除する。貼った画像のファイルも消す */
export async function deleteBoard(userId: string, id: string): Promise<void> {
  const files = await db.$transaction(async (tx) => {
    await ownedBoard(tx, userId, id);
    const images = await tx.boardItem.findMany({
      where: { boardId: id, kind: "image" },
      select: { displayPath: true, thumbPath: true },
    });
    await tx.board.delete({ where: { id } });
    return images.flatMap((i) => [i.displayPath, i.thumbPath]).filter((p): p is string => p !== null);
  });
  await removeFiles(files);
}

// ---------- 貼りもの ----------

/** 付箋・リンクを貼る。いちばん手前に置く */
export async function createItem(
  userId: string,
  boardId: string,
  input: BoardItemCreateInput,
): Promise<BoardItem> {
  const row = await db.$transaction(async (tx) => {
    await ownedBoard(tx, userId, boardId);
    const z = await nextZ(tx, boardId);
    const { kind, x, y, width, height, rotation } = input;
    const extra =
      input.kind === "note"
        ? { color: input.color, text: input.text }
        : { url: input.url, title: input.title };
    const created = await tx.boardItem.create({
      data: { boardId, kind, x, y, width, height, rotation, z, ...extra },
      select: itemSelect,
    });
    await touch(tx, boardId);
    return created;
  });
  return toItem(row);
}

/**
 * 画像を貼る（まとめて10枚まで）。表示用（長辺1600px）とサムネイル（長辺400px）を WebP で保存する。
 * (x, y) から少しずつずらして並べる。写真のように白い縁（左右上10px・下にキャプション用の40px）を付けて、幅は280pxにそろえる。
 */
export async function addImages(
  userId: string,
  boardId: string,
  files: Uint8Array[],
  at: { x: number; y: number },
): Promise<BoardItem[]> {
  if (files.length === 0) throw new InvalidInputError("file", "画像を選んでください");
  if (files.length > MAX_FILES) throw new InvalidInputError("file", `一度に貼れるのは${MAX_FILES}枚までです`);
  await ownedBoard(db, userId, boardId);

  const prepared = [];
  for (const [i, f] of files.entries()) {
    const label = files.length > 1 ? `${i + 1}枚目の画像` : "画像";
    if (f.byteLength > MAX_FILE_SIZE)
      throw new FileRejectedError("too_large", `${label}が20MBを超えています`);
    if (!detectImageType(f))
      throw new FileRejectedError("unsupported", `${label}はPNG・JPEG・WebPではありません`);
    try {
      prepared.push(await convertImage(Buffer.from(f)));
    } catch {
      throw new FileRejectedError("unsupported", `${label}を画像として読み込めませんでした`);
    }
  }

  const written: { id: string; displayPath: string; thumbPath: string; w: number; h: number }[] = [];
  try {
    for (const p of prepared) {
      const id = randomUUID();
      const dir = boardItemDir(userId, boardId, id);
      const displayPath = path.posix.join(dir, "display.webp");
      const thumbPath = path.posix.join(dir, "thumb.webp");
      written.push({ id, displayPath, thumbPath, w: p.width, h: p.height });
      await writeUpload(displayPath, p.display);
      await writeUpload(thumbPath, p.thumb);
    }
    const ids = await db.$transaction(async (tx) => {
      let z = await nextZ(tx, boardId);
      for (const [i, w] of written.entries()) {
        const width = 280;
        const photo = Math.round(((width - 20) * w.h) / Math.max(1, w.w));
        const height = Math.max(80, Math.min(4000, photo + 50));
        await tx.boardItem.create({
          data: {
            id: w.id,
            boardId,
            kind: "image",
            x: at.x + i * 36,
            y: at.y + i * 36,
            width,
            height,
            rotation: [-2, 1.5, -1, 2.5][i % 4],
            z: z++,
            displayPath: w.displayPath,
            thumbPath: w.thumbPath,
          },
        });
      }
      await touch(tx, boardId);
      return written.map((w) => w.id);
    });
    const rows = await db.boardItem.findMany({
      where: { id: { in: ids } },
      orderBy: { z: "asc" },
      select: itemSelect,
    });
    return rows.map(toItem);
  } catch (e) {
    await removeFiles(written.flatMap((w) => [w.displayPath, w.thumbPath]));
    throw e;
  }
}

/** 位置・大きさ・回転・重なり順・中身の更新 */
export async function updateItem(
  userId: string,
  id: string,
  input: BoardItemUpdateInput,
): Promise<BoardItem> {
  const row = await db.$transaction(async (tx) => {
    const item = await ownedItem(tx, userId, id);
    const { order, color, text, url, title, ...geometry } = input;
    let z: number | undefined;
    if (order === "front") z = await nextZ(tx, item.boardId);
    if (order === "back") {
      const first = await tx.boardItem.aggregate({ where: { boardId: item.boardId }, _min: { z: true } });
      z = (first._min.z ?? 0) - 1;
    }
    // 種類に合わない項目（画像の色など）は無視する
    const content = item.kind === "note" ? { color, text } : item.kind === "link" ? { url, title } : { text };
    const updated = await tx.boardItem.update({
      where: { id },
      data: { ...geometry, ...content, ...(z !== undefined ? { z } : {}) },
      select: itemSelect,
    });
    await touch(tx, item.boardId);
    return updated;
  });
  return toItem(row);
}

export async function deleteItem(userId: string, id: string): Promise<void> {
  const files = await db.$transaction(async (tx) => {
    const item = await ownedItem(tx, userId, id);
    await tx.boardItem.delete({ where: { id } });
    await touch(tx, item.boardId);
    return [item.displayPath, item.thumbPath].filter((p): p is string => p !== null);
  });
  await removeFiles(files);
}

export async function getItemFile(userId: string, id: string, size: "thumb" | "display") {
  const item = await ownedItem(db, userId, id);
  const rel = size === "thumb" ? item.thumbPath : item.displayPath;
  if (!rel) throw new NotFoundError("画像が見つかりません");
  return { absolutePath: resolveUploadPath(rel), updatedAt: item.updatedAt };
}
