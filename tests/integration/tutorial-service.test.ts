import "dotenv/config";
import { existsSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";

// 結合テスト：初回チュートリアル（サンプルを入れて、終わったら消す）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-tutorial-${Date.now()}`;

describe.skipIf(!hasDb)("tutorial-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const { registerUser } = await import("@/server/services/auth-service");
  const t = await import("@/server/services/tutorial-service");
  const { getCharacter } = await import("@/server/services/character-service");
  const { getIllustrationFile } = await import("@/server/services/illustration-service");

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  const register = (n: string) =>
    registerUser({
      displayName: n,
      email: `${prefix}-${n}@example.com`,
      password: "abcd1234",
      passwordConfirm: "abcd1234",
    });

  it("新しく登録した人はチュートリアル中で、始めるとサンプルが1組だけ入る", async () => {
    const u = await register("a");
    expect(await t.getTutorialState(u.id)).toEqual({ active: true, sample: null });
    // 同時に呼ばれても1組だけ
    const [s1] = await Promise.all([t.startTutorial(u.id), t.startTutorial(u.id)]);
    const state = await t.getTutorialState(u.id);
    expect(state.active && state.sample).toBeTruthy();
    expect(await db.character.count({ where: { userId: u.id } })).toBe(1);
    expect(await db.term.count({ where: { userId: u.id } })).toBe(3);
    expect(await db.tag.count({ where: { userId: u.id } })).toBe(1);
    if (!state.active || !state.sample) throw new Error("no sample");
    const c = await getCharacter(u.id, state.sample.characterId);
    expect(c.name).toBe("サンプル");
    expect(c.profile).toBeNull();
    expect(c.terms.map((x) => x.name).sort()).toEqual(["2年A組", "美術部"]);
    expect(c.illustrations).toHaveLength(1);
    expect(s1.active).toBe(true);
  });

  it("終えるとサンプルと画像と履歴が消え、もうチュートリアルは出ない", async () => {
    const u = await register("b");
    const state = await t.startTutorial(u.id);
    if (!state.active || !state.sample) throw new Error("no sample");
    const c = await getCharacter(u.id, state.sample.characterId);
    const file = await getIllustrationFile(u.id, c.illustrations[0].id, "display");
    expect(existsSync(file.absolutePath)).toBe(true);
    await t.finishTutorial(u.id);
    expect(await t.getTutorialState(u.id)).toEqual({ active: false });
    expect(await db.character.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.term.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.tag.count({ where: { userId: u.id } })).toBe(0);
    expect(await db.changeHistory.count({ where: { userId: u.id } })).toBe(0);
    expect(existsSync(file.absolutePath)).toBe(false);
  });

  it("自分で作ったデータは消さず、設定からもう一度見られる", async () => {
    const u = await register("c");
    await t.startTutorial(u.id);
    await db.tag.create({ data: { userId: u.id, name: "自分のタグ" } });
    await t.finishTutorial(u.id);
    expect(await db.tag.count({ where: { userId: u.id } })).toBe(1);
    await t.restartTutorial(u.id);
    expect(await t.getTutorialState(u.id)).toEqual({ active: true, sample: null });
  });
});
