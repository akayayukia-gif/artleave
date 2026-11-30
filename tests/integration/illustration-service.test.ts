import "dotenv/config";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { illustrationUpdateSchema } from "@/schemas/illustration";

// 結合テスト：イラスト（F-09。実際の PostgreSQL と一時フォルダを使う）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-ill-${Date.now()}`;
const uploadDir = mkdtempSync(path.join(os.tmpdir(), "artleave-uploads-"));
process.env.UPLOAD_DIR = uploadDir;

const png = (color: string, w = 800, h = 1000) =>
  sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .png()
    .toBuffer();

describe.skipIf(!hasDb)("illustration-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const ill = await import("@/server/services/illustration-service");
  const chars = await import("@/server/services/character-service");
  const { removeFiles, resolveUploadPath } = await import("@/server/storage");
  const { NotFoundError, FileRejectedError, InvalidInputError } = await import("@/server/errors");

  let userA = "";
  let userB = "";
  let charA = "";
  const blank = { nameKana: null, personality: null, age: null, species: null, faction: null, profile: null };
  const pathsOf = (id: string) =>
    db.illustration.findUniqueOrThrow({
      where: { id },
      select: { originalPath: true, displayPath: true, thumbPath: true },
    });
  const filesExist = (p: Record<string, string>) =>
    Object.values(p).every((r) => existsSync(resolveUploadPath(r)));

  beforeAll(async () => {
    const mk = (n: string) =>
      db.user.create({
        data: { email: `${prefix}-${n}@example.com`, passwordHash: "x", displayName: n },
        select: { id: true },
      });
    userA = (await mk("a")).id;
    userB = (await mk("b")).id;
    charA = (await chars.createCharacter(userA, { ...blank, name: "キャラ", tagIds: [], termIds: [] })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
    rmSync(uploadDir, { recursive: true, force: true });
  });

  it("アップロードすると3種類のファイルができ、最初の1枚がメインになる", async () => {
    const items = await ill.uploadIllustrations(userA, charA, [await png("#f00"), await png("#0f0")], {
      kindLabel: "立ち絵",
      caption: "正装",
    });
    expect(items.map((i) => [i.sortOrder, i.kindLabel, i.caption, i.isMain])).toEqual([
      [0, "立ち絵", "正装", true],
      [1, "立ち絵", "正装", false],
    ]);
    expect(items[0]).toMatchObject({ width: 800, height: 1000, mimeType: "image/png" });
    expect(items[0].thumbUrl).toMatch(/\/file\?size=thumb&v=\d+$/);
    const p = await pathsOf(items[0].id);
    expect(p.originalPath.startsWith(`${userA}/${charA}/${items[0].id}/`)).toBe(true);
    expect(filesExist(p)).toBe(true);

    const detail = await chars.getCharacter(userA, charA);
    expect(detail.mainIllustrationId).toBe(items[0].id);
    // 追加分はメインを変えず、後ろに並ぶ
    const [third] = await ill.uploadIllustrations(userA, charA, [await png("#00f")], {
      kindLabel: "表情差分",
      caption: null,
    });
    expect(third).toMatchObject({ sortOrder: 2, isMain: false });
  });

  it("形式が違う・大きすぎる・枚数が多いファイルは、1枚も登録しない", async () => {
    const before = await db.illustration.count({ where: { characterId: charA } });
    const fake = new TextEncoder().encode("GIF89a not really");
    await expect(
      ill.uploadIllustrations(userA, charA, [await png("#123"), fake], {
        kindLabel: "立ち絵",
        caption: null,
      }),
    ).rejects.toBeInstanceOf(FileRejectedError);
    const huge = new Uint8Array(20 * 1024 * 1024 + 1);
    huge.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    await expect(
      ill.uploadIllustrations(userA, charA, [huge], { kindLabel: "立ち絵", caption: null }),
    ).rejects.toMatchObject({
      reason: "too_large",
    });
    const eleven = Array.from({ length: 11 }, () => new Uint8Array(1));
    await expect(
      ill.uploadIllustrations(userA, charA, eleven, { kindLabel: "立ち絵", caption: null }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    expect(await db.illustration.count({ where: { characterId: charA } })).toBe(before);
  });

  it("並び順を変えると、指定した位置に入り全体が詰め直される", async () => {
    const list = await ill.listIllustrations(userA, charA);
    const moved = await ill.updateIllustration(
      userA,
      list[2].id,
      illustrationUpdateSchema.parse({ sortOrder: 0, caption: "  笑顔 " }),
    );
    expect(moved).toMatchObject({ sortOrder: 0, caption: "笑顔" });
    const after = await ill.listIllustrations(userA, charA);
    expect(after.map((i) => i.id)).toEqual([list[2].id, list[0].id, list[1].id]);
    expect(after.map((i) => i.sortOrder)).toEqual([0, 1, 2]);
  });

  it("差し替えると新しいファイルになり、古いファイルは消える", async () => {
    const [first] = await ill.listIllustrations(userA, charA);
    const old = await pathsOf(first.id);
    const replaced = await ill.replaceIllustrationFile(
      userA,
      first.id,
      await sharp({ create: { width: 600, height: 300, channels: 3, background: "#ff0" } })
        .jpeg()
        .toBuffer(),
    );
    expect(replaced).toMatchObject({ width: 600, height: 300, mimeType: "image/jpeg" });
    expect(replaced.updatedAt.getTime()).toBeGreaterThanOrEqual(first.updatedAt.getTime());
    const now = await pathsOf(first.id);
    expect(now.originalPath).not.toBe(old.originalPath);
    expect(filesExist(now)).toBe(true);
    expect(Object.values(old).some((r) => existsSync(resolveUploadPath(r)))).toBe(false);
  });

  it("メインを消すと、残りの先頭がメインになる。全部消すと未設定に戻る", async () => {
    const list = await ill.listIllustrations(userA, charA);
    const main = list.find((i) => i.isMain);
    if (!main) throw new Error("メインがありません");
    const { filePaths } = await ill.deleteIllustration(userA, main.id);
    await removeFiles(filePaths);
    expect(filePaths.some((r) => existsSync(resolveUploadPath(r)))).toBe(false);
    const rest = await ill.listIllustrations(userA, charA);
    expect(rest.find((i) => i.isMain)?.id).toBe(rest[0].id);
    for (const i of rest) await ill.deleteIllustration(userA, i.id);
    expect((await chars.getCharacter(userA, charA)).mainIllustrationId).toBeNull();
  });

  it("他人のキャラ・イラストは存在しないものとして扱う", async () => {
    const [mine] = await ill.uploadIllustrations(userA, charA, [await png("#888")], {
      kindLabel: "その他",
      caption: null,
    });
    await expect(ill.listIllustrations(userB, charA)).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      ill.uploadIllustrations(userB, charA, [await png("#888")], { kindLabel: "立ち絵", caption: null }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(ill.getIllustrationFile(userB, mine.id, "display")).rejects.toBeInstanceOf(NotFoundError);
    await expect(ill.updateIllustration(userB, mine.id, { caption: "x" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(ill.deleteIllustration(userB, mine.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(ill.getIllustrationFile(userA, "not-a-uuid", "thumb")).rejects.toBeInstanceOf(NotFoundError);
    const f = await ill.getIllustrationFile(userA, mine.id, "original");
    expect(f.mimeType).toBe("image/png");
    expect(existsSync(f.absolutePath)).toBe(true);
  });

  it("キャラを消すと、イラストのファイルの場所も返る", async () => {
    const { filePaths } = await chars.deleteCharacter(userA, charA);
    expect(filePaths.length).toBe(3);
    await removeFiles(filePaths);
    expect(filePaths.some((r) => existsSync(resolveUploadPath(r)))).toBe(false);
  });
});
