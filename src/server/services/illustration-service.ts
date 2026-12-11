import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import { isUuid } from "@/schemas/common";
import type {
  IllustrationSize,
  IllustrationUpdateInput,
  IllustrationUploadInput,
} from "@/schemas/illustration";
import { db } from "@/server/db";
import { FileRejectedError, InvalidInputError, NotFoundError } from "@/server/errors";
import { convertImage, detectImageType, MAX_FILE_SIZE, MAX_FILES } from "@/server/image";
import { illustrationDir, removeFiles, resolveUploadPath, writeUpload } from "@/server/storage";

// イラストの業務ロジック（F-09 画像管理、API設計書 4.7 I01〜I06）。
// 他ユーザーのイラストは「存在しない」として扱う。ファイルは DB の登録より先に書き、
// DB の登録に失敗したら書いたファイルを消す。削除は DB から消した後でファイルを消す。

type Tx = Prisma.TransactionClient;

export type Illustration = {
  id: string;
  characterId: string;
  kindLabel: string;
  caption: string | null;
  /** 描いた日（YYYY-MM-DD） */
  drawnOn: string | null;
  /** そのとき意識したこと */
  note: string | null;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  sortOrder: number;
  isMain: boolean;
  thumbUrl: string;
  displayUrl: string;
  createdAt: Date;
  updatedAt: Date;
};

/** 画像の URL。差し替えたら古いキャッシュを使わないよう、更新日時を付ける */
export function illustrationFileUrl(id: string, size: "thumb" | "display" | "original", updatedAt: Date) {
  return `/api/v1/illustrations/${id}/file?size=${size}&v=${updatedAt.getTime()}`;
}

const select = {
  id: true,
  characterId: true,
  kindLabel: true,
  caption: true,
  drawnOn: true,
  note: true,
  width: true,
  height: true,
  fileSize: true,
  mimeType: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
  mainOf: { select: { id: true } },
} satisfies Prisma.IllustrationSelect;

type Row = Prisma.IllustrationGetPayload<{ select: typeof select }>;

function toIllustration({ mainOf, drawnOn, ...r }: Row): Illustration {
  return {
    ...r,
    drawnOn: drawnOn ? drawnOn.toISOString().slice(0, 10) : null,
    isMain: mainOf !== null,
    thumbUrl: illustrationFileUrl(r.id, "thumb", r.updatedAt),
    displayUrl: illustrationFileUrl(r.id, "display", r.updatedAt),
  };
}

const order = [
  { sortOrder: "asc" },
  { createdAt: "asc" },
] satisfies Prisma.IllustrationOrderByWithRelationInput[];

async function ownedCharacter(tx: Tx, userId: string, characterId: string) {
  if (!isUuid(characterId)) throw new NotFoundError("キャラクターが見つかりません");
  const c = await tx.character.findFirst({
    where: { id: characterId, userId },
    select: { id: true, mainIllustrationId: true },
  });
  if (!c) throw new NotFoundError("キャラクターが見つかりません");
  return c;
}

async function ownedIllustration(tx: Tx, userId: string, id: string) {
  if (!isUuid(id)) throw new NotFoundError("イラストが見つかりません");
  const i = await tx.illustration.findFirst({
    where: { id, character: { userId } },
    select: { ...select, originalPath: true, displayPath: true, thumbPath: true },
  });
  if (!i) throw new NotFoundError("イラストが見つかりません");
  return i;
}

/** 受け取ったファイルを確認し、保存する3種類のファイルを作る（まだ書き込まない） */
async function prepare(file: Uint8Array, label: string) {
  if (file.byteLength > MAX_FILE_SIZE) {
    throw new FileRejectedError("too_large", `${label}が20MBを超えています`);
  }
  const type = detectImageType(file);
  if (!type) throw new FileRejectedError("unsupported", `${label}はPNG・JPEG・WebPではありません`);
  try {
    const converted = await convertImage(Buffer.from(file));
    return { type, original: file, ...converted };
  } catch {
    throw new FileRejectedError("unsupported", `${label}を画像として読み込めませんでした`);
  }
}

type Prepared = Awaited<ReturnType<typeof prepare>>;

/** 3種類のファイルを書き、DB に入れるパスを返す。ファイル名に短い印を付け、差し替えで上書きしない */
async function writeFiles(dir: string, p: Prepared) {
  const stamp = randomUUID().slice(0, 8);
  const paths = {
    originalPath: path.posix.join(dir, `original-${stamp}.${p.type.ext}`),
    displayPath: path.posix.join(dir, `display-${stamp}.webp`),
    thumbPath: path.posix.join(dir, `thumb-${stamp}.webp`),
  };
  try {
    await writeUpload(paths.originalPath, p.original);
    await writeUpload(paths.displayPath, p.display);
    await writeUpload(paths.thumbPath, p.thumb);
  } catch (e) {
    await removeFiles(Object.values(paths));
    throw e;
  }
  return paths;
}

const fileColumns = (p: Prepared) => ({
  mimeType: p.type.mimeType,
  width: p.width,
  height: p.height,
  fileSize: p.original.byteLength,
});

// ---------- 公開する処理 ----------

/** I01 一覧（並び順どおり） */
export async function listIllustrations(userId: string, characterId: string): Promise<Illustration[]> {
  await ownedCharacter(db, userId, characterId);
  const rows = await db.illustration.findMany({ where: { characterId }, orderBy: order, select });
  return rows.map(toIllustration);
}

/**
 * I02 アップロード（最大10枚）。すべてのファイルを確認・変換してから保存し、1枚でもだめなら何も登録しない。
 * キャラにメインイラストがなければ、最初の1枚をメインにする。
 */
export async function uploadIllustrations(
  userId: string,
  characterId: string,
  files: Uint8Array[],
  input: IllustrationUploadInput,
): Promise<Illustration[]> {
  if (files.length === 0) throw new InvalidInputError("file", "画像を選んでください");
  if (files.length > MAX_FILES) throw new InvalidInputError("file", `一度に送れるのは${MAX_FILES}枚までです`);
  await ownedCharacter(db, userId, characterId);

  const prepared: Prepared[] = [];
  for (const [i, f] of files.entries()) {
    prepared.push(await prepare(f, files.length > 1 ? `${i + 1}枚目の画像` : "画像"));
  }

  const written: { id: string; paths: Awaited<ReturnType<typeof writeFiles>>; p: Prepared }[] = [];
  try {
    for (const p of prepared) {
      const id = randomUUID();
      written.push({ id, p, paths: await writeFiles(illustrationDir(userId, characterId, id), p) });
    }
    const ids = await db.$transaction(async (tx) => {
      const c = await ownedCharacter(tx, userId, characterId);
      const last = await tx.illustration.aggregate({ where: { characterId }, _max: { sortOrder: true } });
      let next = (last._max.sortOrder ?? -1) + 1;
      for (const w of written) {
        await tx.illustration.create({
          data: {
            id: w.id,
            characterId,
            kindLabel: input.kindLabel,
            caption: input.caption,
            sortOrder: next++,
            ...w.paths,
            ...fileColumns(w.p),
          },
        });
      }
      if (!c.mainIllustrationId) {
        await tx.character.update({
          where: { id: characterId },
          data: { mainIllustrationId: written[0].id },
        });
      }
      return written.map((w) => w.id);
    });
    const rows = await db.illustration.findMany({ where: { id: { in: ids } }, orderBy: order, select });
    return rows.map(toIllustration);
  } catch (e) {
    await removeFiles(written.flatMap((w) => Object.values(w.paths)));
    throw e;
  }
}

/** I03 種類・キャプション・並び順の更新 */
export async function updateIllustration(
  userId: string,
  id: string,
  input: IllustrationUpdateInput,
): Promise<Illustration> {
  return db.$transaction(async (tx) => {
    const current = await ownedIllustration(tx, userId, id);
    const data: Prisma.IllustrationUpdateInput = {};
    if (input.kindLabel !== undefined) data.kindLabel = input.kindLabel;
    if (input.caption !== undefined) data.caption = input.caption;
    if (input.drawnOn !== undefined)
      data.drawnOn = input.drawnOn ? new Date(`${input.drawnOn}T00:00:00Z`) : null;
    if (input.note !== undefined) data.note = input.note;
    if (Object.keys(data).length) await tx.illustration.update({ where: { id }, data });

    if (input.sortOrder !== undefined) {
      // 指定した位置へ移し、全体を 0,1,2… に詰め直す
      const siblings = await tx.illustration.findMany({
        where: { characterId: current.characterId },
        orderBy: order,
        select: { id: true, sortOrder: true },
      });
      const ids = siblings.map((s) => s.id).filter((s) => s !== id);
      ids.splice(Math.min(input.sortOrder, ids.length), 0, id);
      for (const [i, sid] of ids.entries()) {
        if (siblings.find((s) => s.id === sid)?.sortOrder !== i) {
          await tx.illustration.update({ where: { id: sid }, data: { sortOrder: i } });
        }
      }
    }
    return toIllustration(await tx.illustration.findUniqueOrThrow({ where: { id }, select }));
  });
}

/** I04 画像の差し替え。新しいファイルを書いて DB を切り替えてから、古いファイルを消す */
export async function replaceIllustrationFile(
  userId: string,
  id: string,
  file: Uint8Array,
): Promise<Illustration> {
  const current = await ownedIllustration(db, userId, id);
  const p = await prepare(file, "画像");
  const paths = await writeFiles(illustrationDir(userId, current.characterId, id), p);
  try {
    const row = await db.$transaction(async (tx) => {
      await ownedIllustration(tx, userId, id);
      return tx.illustration.update({ where: { id }, data: { ...paths, ...fileColumns(p) }, select });
    });
    await removeFiles([current.originalPath, current.displayPath, current.thumbPath]);
    return toIllustration(row);
  } catch (e) {
    await removeFiles(Object.values(paths));
    throw e;
  }
}

/**
 * I05 削除。メインだったら、残りの先頭をメインにする（残りがなければ未設定）。
 * 消すべきファイルのパスを返すので、呼び出し側で removeFiles する。
 */
export async function deleteIllustration(userId: string, id: string): Promise<{ filePaths: string[] }> {
  return db.$transaction(async (tx) => {
    const current = await ownedIllustration(tx, userId, id);
    await tx.illustration.delete({ where: { id } });
    if (current.mainOf) {
      const next = await tx.illustration.findFirst({
        where: { characterId: current.characterId },
        orderBy: order,
        select: { id: true },
      });
      await tx.character.update({
        where: { id: current.characterId },
        data: { mainIllustrationId: next?.id ?? null },
      });
    }
    return { filePaths: [current.originalPath, current.displayPath, current.thumbPath] };
  });
}

/** I06 画像ファイルの場所と形式 */
export async function getIllustrationFile(userId: string, id: string, size: IllustrationSize) {
  const i = await ownedIllustration(db, userId, id);
  const rel = size === "original" ? i.originalPath : size === "thumb" ? i.thumbPath : i.displayPath;
  return {
    absolutePath: resolveUploadPath(rel),
    mimeType: size === "original" ? i.mimeType : "image/webp",
    updatedAt: i.updatedAt,
  };
}
