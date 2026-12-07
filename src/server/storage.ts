import "server-only";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

// 画像ファイルの保存先（UPLOAD_DIR）を扱う。
// 置き場所は {userId}/{characterId}/{illustrationId}/ の下（方式設計書 2. 画像処理方式）。

/** UPLOAD_DIR からの相対パスを絶対パスにする。UPLOAD_DIR の外を指すパスは拒否する */
export function resolveUploadPath(relative: string): string {
  const root = path.resolve(env.UPLOAD_DIR);
  const full = path.resolve(root, relative);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error(`保存先の外を指すパスです: ${relative}`);
  }
  return full;
}

/**
 * ファイルを削除する。DBの削除が終わった後に呼ぶ。
 * 失敗しても例外にはせずログに残す（残ったファイルは週1回のバッチ B-04 が掃除する）。
 */
export async function removeFiles(relativePaths: string[]): Promise<void> {
  await Promise.all(
    relativePaths.map(async (p) => {
      try {
        await rm(resolveUploadPath(p), { force: true });
      } catch (e) {
        console.warn("[storage] ファイルを削除できませんでした", p, e);
      }
    }),
  );
}

/** UPLOAD_DIR からの相対パスにファイルを書く（フォルダが無ければ作る） */
export async function writeUpload(relative: string, data: Uint8Array): Promise<void> {
  const full = resolveUploadPath(relative);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
}

/** イラスト1枚分のフォルダ（UPLOAD_DIR からの相対パス） */
export function illustrationDir(userId: string, characterId: string, illustrationId: string): string {
  return path.posix.join(userId, characterId, illustrationId);
}

/** 資料ボードに貼った画像1枚分のフォルダ（UPLOAD_DIR からの相対パス） */
export function boardItemDir(userId: string, boardId: string, itemId: string): string {
  return path.posix.join(userId, "boards", boardId, itemId);
}
