import "dotenv/config";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// 結合テスト：絵の軌跡（F-06）。描いた日の順、空ならアップロード日、意識したことのメモ

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-journey-${Date.now()}`;

describe.skipIf(!hasDb)("journey-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser } = await import("@/server/services/auth-service");
  const { createCharacter } = await import("@/server/services/character-service");
  const { characterCreateSchema } = await import("@/schemas/character");
  const { illustrationUploadSchema, illustrationUpdateSchema } = await import("@/schemas/illustration");
  const ill = await import("@/server/services/illustration-service");
  const { listJourney } = await import("@/server/services/journey-service");

  let me = "";
  let other = "";
  const ids: string[] = [];
  let charA = "";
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
    const charB = (await createCharacter(me, characterCreateSchema.parse({ name: "B" }))).id;
    const png = new Uint8Array(readFileSync("public/brand/logo-ink.png"));
    const up = (c: string) =>
      ill.uploadIllustrations(me, c, [png], illustrationUploadSchema.parse({ kindLabel: "立ち絵" }));
    ids.push((await up(charA))[0].id, (await up(charB))[0].id, (await up(charA))[0].id);
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  it("描いた日と意識したことを保存でき、描いた日の順に並ぶ（空ならアップロード日）", async () => {
    await ill.updateIllustration(
      me,
      ids[0],
      illustrationUpdateSchema.parse({ drawnOn: "2025-04-12", note: "線を細く" }),
    );
    await ill.updateIllustration(me, ids[1], illustrationUpdateSchema.parse({ drawnOn: "2024-01-05" }));
    const asc = await listJourney(me);
    expect(asc.map((i) => i.id)).toEqual([ids[1], ids[0], ids[2]]);
    expect(asc[1]).toMatchObject({
      drawnOn: "2025-04-12",
      dated: true,
      note: "線を細く",
      character: { name: "A" },
    });
    expect(asc[2].dated).toBe(false);
    expect(asc[2].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await listJourney(me, { order: "desc" })).map((i) => i.id)).toEqual([ids[2], ids[0], ids[1]]);
  });

  it("キャラで絞り込め、他人の絵は出ない", async () => {
    expect((await listJourney(me, { characterId: charA })).map((i) => i.character.name)).toEqual(["A", "A"]);
    expect(await listJourney(other)).toHaveLength(0);
  });

  it("描いた日は消せて、未来の日付や形の違う日付はエラー", async () => {
    const cleared = await ill.updateIllustration(
      me,
      ids[1],
      illustrationUpdateSchema.parse({ drawnOn: null }),
    );
    expect(cleared.drawnOn).toBeNull();
    expect(illustrationUpdateSchema.safeParse({ drawnOn: "2999-01-01" }).success).toBe(false);
    expect(illustrationUpdateSchema.safeParse({ drawnOn: "2025/04/12" }).success).toBe(false);
  });
});
