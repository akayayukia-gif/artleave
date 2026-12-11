import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 結合テスト：相関図（F-07、テスト仕様 07-xx）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-rel-${Date.now()}`;

describe.skipIf(!hasDb)("relationship-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser } = await import("@/server/services/auth-service");
  const { createCharacter } = await import("@/server/services/character-service");
  const { characterCreateSchema } = await import("@/schemas/character");
  const { relationshipCreateSchema, relationshipUpdateSchema } = await import("@/schemas/relationship");
  const s = await import("@/server/services/relationship-service");
  const { ConflictError, NotFoundError, InvalidInputError } = await import("@/server/errors");

  let me = "";
  let other = "";
  const c: string[] = [];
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
    for (const n of ["A", "B", "C"])
      c.push((await createCharacter(me, characterCreateSchema.parse({ name: n }))).id);
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  const rel = (from: string, to: string, label: string, extra: object = {}) =>
    relationshipCreateSchema.parse({ fromCharacterId: from, toCharacterId: to, label, ...extra });

  it("関係を追加すると相関図に出て、位置のない写真は position が null", async () => {
    const e = await s.createRelationship(
      me,
      rel(c[0], c[1], "ライバル", { relationType: "rival", isBidirectional: true }),
    );
    const map = await s.getRelationshipMap(me);
    expect(map.nodes.map((n) => n.name)).toEqual(["A", "B", "C"]);
    expect(map.nodes[0].position).toBeNull();
    expect(map.edges).toEqual([
      expect.objectContaining({
        id: e.id,
        from: c[0],
        to: c[1],
        relationType: "rival",
        isBidirectional: true,
      }),
    ]);
  });

  it("同じ2人・同じラベルは重複エラー、同じキャラ同士は入力エラー", async () => {
    await expect(s.createRelationship(me, rel(c[0], c[1], "ライバル"))).rejects.toBeInstanceOf(ConflictError);
    expect(
      relationshipCreateSchema.safeParse({ fromCharacterId: c[0], toCharacterId: c[0], label: "x" }).success,
    ).toBe(false);
  });

  it("更新・削除でき、写真の位置を保存できる", async () => {
    const e = await s.createRelationship(me, rel(c[1], c[2], "友人"));
    const u = await s.updateRelationship(
      me,
      e.id,
      relationshipUpdateSchema.parse({ relationType: "family", label: "兄", note: "年が3つ上" }),
    );
    expect(u).toMatchObject({ relationType: "family", label: "兄", note: "年が3つ上" });
    await s.saveNodePositions(me, [
      { characterId: c[0], x: 120.4, y: 80 },
      { characterId: c[1], x: 400, y: 260.6 },
    ]);
    await s.saveNodePositions(me, [{ characterId: c[0], x: 150, y: 90 }]);
    const map = await s.getRelationshipMap(me);
    expect(map.nodes.find((n) => n.id === c[0])?.position).toEqual({ x: 150, y: 90 });
    expect(map.nodes.find((n) => n.id === c[1])?.position).toEqual({ x: 400, y: 261 });
    await s.deleteRelationship(me, e.id);
    expect((await s.getRelationshipMap(me)).edges).toHaveLength(1);
  });

  it("他人のキャラ・関係は扱えない", async () => {
    const [e] = (await s.getRelationshipMap(me)).edges;
    const x = (await createCharacter(other, characterCreateSchema.parse({ name: "X" }))).id;
    await expect(s.createRelationship(me, rel(c[0], x, "敵"))).rejects.toBeInstanceOf(InvalidInputError);
    await expect(s.updateRelationship(other, e.id, { label: "x" })).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.deleteRelationship(other, e.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.saveNodePositions(other, [{ characterId: c[0], x: 0, y: 0 }])).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    expect((await s.getRelationshipMap(other)).edges).toHaveLength(0);
  });
});
