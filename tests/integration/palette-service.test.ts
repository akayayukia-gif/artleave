import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 結合テスト：カラーパレット（F-10、テスト仕様 10-01〜10-03）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-palette-${Date.now()}`;

describe.skipIf(!hasDb)("palette-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser } = await import("@/server/services/auth-service");
  const { createCharacter, getCharacter } = await import("@/server/services/character-service");
  const { characterCreateSchema } = await import("@/schemas/character");
  const { paletteColorCreateSchema, paletteColorUpdateSchema } = await import("@/schemas/palette");
  const p = await import("@/server/services/palette-service");
  const { NotFoundError, InvalidInputError } = await import("@/server/errors");

  let me = "";
  let other = "";
  let charId = "";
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
    charId = (await createCharacter(me, characterCreateSchema.parse({ name: "A" }))).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  it("色を足すと後ろに並び、カラーコードは大文字にそろう", async () => {
    await p.addPaletteColor(
      me,
      charId,
      paletteColorCreateSchema.parse({ hex: "#c9d6ff", name: "髪", usage: "hair" }),
    );
    await p.addPaletteColor(me, charId, paletteColorCreateSchema.parse({ hex: "#C0392B" }));
    const list = await p.listPalette(me, charId);
    expect(list.map((c) => [c.hex, c.name, c.usage, c.sortOrder])).toEqual([
      ["#C9D6FF", "髪", "hair", 0],
      ["#C0392B", null, "other", 1],
    ]);
    expect((await getCharacter(me, charId)).paletteColors.map((c) => c.hex)).toEqual(["#C9D6FF", "#C0392B"]);
  });

  it("形式の違うカラーコードはエラー", () => {
    for (const hex of ["#12345G", "123456", "#FFF"]) {
      expect(paletteColorCreateSchema.safeParse({ hex }).success).toBe(false);
    }
    expect(paletteColorUpdateSchema.safeParse({}).success).toBe(false);
  });

  it("名前・用途・色を変え、並び替えられる", async () => {
    const [a, b] = await p.listPalette(me, charId);
    const updated = await p.updatePaletteColor(
      me,
      b.id,
      paletteColorUpdateSchema.parse({ name: "瞳", usage: "eye", hex: "#aa0000" }),
    );
    expect(updated).toMatchObject({ name: "瞳", usage: "eye", hex: "#AA0000" });
    const reordered = await p.reorderPalette(me, charId, [b.id, a.id]);
    expect(reordered.map((c) => c.id)).toEqual([b.id, a.id]);
    await expect(p.reorderPalette(me, charId, [a.id])).rejects.toBeInstanceOf(InvalidInputError);
  });

  it("削除でき、他人のキャラ・色は操作できない", async () => {
    const [first] = await p.listPalette(me, charId);
    await expect(p.listPalette(other, charId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(p.updatePaletteColor(other, first.id, { name: "x" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(p.deletePaletteColor(other, first.id)).rejects.toBeInstanceOf(NotFoundError);
    await p.deletePaletteColor(me, first.id);
    expect(await p.listPalette(me, charId)).toHaveLength(1);
  });
});
