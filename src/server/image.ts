import "server-only";
import sharp from "sharp";

// 画像の形式判定と変換（方式設計書 2. 画像処理方式）。
// 形式はファイル名や Content-Type を信用せず、先頭バイトで判定する。

export type ImageType = { mimeType: "image/png" | "image/jpeg" | "image/webp"; ext: "png" | "jpg" | "webp" };

export const MAX_FILE_SIZE = 20 * 1024 * 1024;
export const MAX_FILES = 10;

/** 先頭バイトから PNG／JPEG／WebP を見分ける。どれでもなければ null */
export function detectImageType(buf: Uint8Array): ImageType | null {
  const at = (i: number, bytes: number[]) => bytes.every((b, k) => buf[i + k] === b);
  if (buf.length >= 8 && at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mimeType: "image/png", ext: "png" };
  }
  if (buf.length >= 3 && at(0, [0xff, 0xd8, 0xff])) return { mimeType: "image/jpeg", ext: "jpg" };
  // RIFF....WEBP
  if (buf.length >= 12 && at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) {
    return { mimeType: "image/webp", ext: "webp" };
  }
  return null;
}

export type Converted = { display: Buffer; thumb: Buffer; width: number; height: number };

/**
 * 表示用（長辺1600px・品質85）とサムネイル（長辺400px・品質80）を WebP で作る。
 * 撮影時の向きを反映してから縮小し、メタデータ（撮影情報など）は書き出さない。
 * 画像として読めないときは例外を投げる。
 */
export async function convertImage(buf: Buffer): Promise<Converted> {
  const base = sharp(buf, { failOn: "error" }).rotate();
  const { data: display, info } = await base
    .clone()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  const thumb = await base
    .clone()
    .resize({ width: 400, height: 400, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  // 原本の大きさ（向きを反映した後）
  const meta = await sharp(buf).metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  const width = (rotated ? meta.height : meta.width) ?? info.width;
  const height = (rotated ? meta.width : meta.height) ?? info.height;
  return { display, thumb, width, height };
}
