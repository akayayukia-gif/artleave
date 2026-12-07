import "dotenv/config";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 結合テスト：資料ボード（F-11）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-board-${Date.now()}`;

describe.skipIf(!hasDb)("board-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser } = await import("@/server/services/auth-service");
  const { createCharacter } = await import("@/server/services/character-service");
  const s = await import("@/server/services/board-service");
  const { characterCreateSchema } = await import("@/schemas/character");
  const { NotFoundError, InvalidInputError } = await import("@/server/errors");

  let me = "";
  let other = "";
  let charA = "";
  let charB = "";

  beforeAll(async () => {
    const reg = (n: string) =>
      registerUser({
        displayName: n,
        email: `${prefix}-${n}@example.com`,
        password: "abcd1234",
        passwordConfirm: "abcd1234",
      });
    me = (await reg("me")).id;
    other = (await reg("other")).id;
    charA = (await createCharacter(me, characterCreateSchema.parse({ name: "A" }))).id;
    charB = (await createCharacter(me, characterCreateSchema.parse({ name: "B" }))).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  it("ボードを作り、付箋とリンクを貼ると一覧に件数とキャラが出る", async () => {
    const b = await s.createBoard(me, { name: "制服まわり", characterIds: [charA] });
    await s.createItem(me, b.id, {
      kind: "note",
      x: 10,
      y: 20,
      width: 200,
      height: 180,
      rotation: 0,
      color: "pink",
      text: "リボンは赤",
    });
    await s.createItem(me, b.id, {
      kind: "link",
      x: 300,
      y: 20,
      width: 260,
      height: 110,
      rotation: 0,
      url: "https://example.com/a",
      title: "襟",
    });
    const [listed] = await s.listBoards(me, charA);
    expect(listed.name).toBe("制服まわり");
    expect(listed.counts).toEqual({ image: 0, note: 1, link: 1 });
    expect(listed.characters.map((c) => c.name)).toEqual(["A"]);
    expect(await s.listBoards(me, charB)).toHaveLength(0);
  });

  it("貼ったものを動かし、手前・奥に入れ替えられる", async () => {
    const b = await s.createBoard(me, { name: "並び", characterIds: [] });
    const n1 = await s.createItem(me, b.id, {
      kind: "note",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      color: "pink",
      text: null,
    });
    const n2 = await s.createItem(me, b.id, {
      kind: "note",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      color: "cyan",
      text: null,
    });
    expect(n2.z).toBeGreaterThan(n1.z);
    const moved = await s.updateItem(me, n1.id, { x: 120, y: 40, width: 150, rotation: -3, order: "front" });
    expect(moved).toMatchObject({ x: 120, y: 40, width: 150, rotation: -3 });
    expect(moved.z).toBeGreaterThan(n2.z);
    const back = await s.updateItem(me, moved.id, { order: "back" });
    expect(back.z).toBeLessThan(n2.z);
    const detail = await s.getBoard(me, b.id);
    expect(detail.items.map((i) => i.id)).toEqual([n1.id, n2.id]);
  });

  it("画像を貼るとファイルができ、ボードを消すとファイルも消える", async () => {
    const b = await s.createBoard(me, { name: "画像", characterIds: [] });
    const png = readFileSync("public/brand/logo-ink.png");
    const [img] = await s.addImages(me, b.id, [new Uint8Array(png)], { x: 50, y: 60 });
    expect(img.kind).toBe("image");
    expect(img.width).toBe(280);
    expect(img.thumbUrl).toContain(`/api/v1/board-items/${img.id}/file?size=thumb`);
    const file = await s.getItemFile(me, img.id, "display");
    expect(readFileSync(file.absolutePath).subarray(8, 12).toString()).toBe("WEBP");
    await s.deleteBoard(me, b.id);
    expect(() => readFileSync(file.absolutePath)).toThrow();
  });

  it("キャラの紐づけを付け外しでき、他人のキャラは紐づけられない", async () => {
    const b = await s.createBoard(me, { name: "紐づけ", characterIds: [] });
    await s.linkCharacter(me, b.id, charB, true);
    expect((await s.listBoards(me, charB)).map((x) => x.id)).toContain(b.id);
    await s.linkCharacter(me, b.id, charB, false);
    expect((await s.listBoards(me, charB)).map((x) => x.id)).not.toContain(b.id);
    const otherChar = (await createCharacter(other, characterCreateSchema.parse({ name: "X" }))).id;
    await expect(s.updateBoard(me, b.id, { characterIds: [otherChar] })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
  });

  it("他人のボード・貼りものは見えない", async () => {
    const b = await s.createBoard(me, { name: "秘密", characterIds: [] });
    const n = await s.createItem(me, b.id, {
      kind: "note",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      color: "pink",
      text: "x",
    });
    await expect(s.getBoard(other, b.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.updateItem(other, n.id, { x: 1 })).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.deleteItem(other, n.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await s.listBoards(other)).toHaveLength(0);
  });
});
