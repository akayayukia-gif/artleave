import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { characterUpdateSchema } from "@/schemas/character";
import { sinceOf } from "@/schemas/history";
import { termCreateSchema, termUpdateSchema } from "@/schemas/term";

// 結合テスト：変更履歴の閲覧と復元（F-13。実際の PostgreSQL を使う）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-hist-${Date.now()}`;

describe.skipIf(!hasDb)("history-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const hist = await import("@/server/services/history-service");
  const chars = await import("@/server/services/character-service");
  const terms = await import("@/server/services/term-service");
  const tags = await import("@/server/services/tag-service");
  const { NotFoundError, ConflictError } = await import("@/server/errors");

  let userA = "";
  let userB = "";
  let charId = "";
  const blank = { nameKana: null, personality: null, age: null, species: null, faction: null, profile: null };
  const page = { page: 1, perPage: 50 };
  const latest = async (targetId: string) =>
    (await hist.listHistories(userA, { ...page, targetId })).items[0];

  beforeAll(async () => {
    const mk = (n: string) =>
      db.user.create({
        data: { email: `${prefix}-${n}@example.com`, passwordHash: "x", displayName: n },
        select: { id: true },
      });
    userA = (await mk("a")).id;
    userB = (await mk("b")).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  it("キャラの作成・更新が新しい順に並び、変わった項目の名前が出る", async () => {
    const tag = await tags.createTag(userA, { name: "主人公", category: null });
    const c = await chars.createCharacter(userA, {
      ...blank,
      name: "キャラクター01",
      personality: "負けず嫌い。",
      tagIds: [tag.id],
      termIds: [],
    });
    charId = c.id;
    await chars.updateCharacter(
      userA,
      c.id,
      characterUpdateSchema.parse({ personality: "負けず嫌いだが面倒見がよい。", age: "17" }),
    );
    const { items, total } = await hist.listHistories(userA, page);
    expect(total).toBe(2);
    expect(items.map((i) => i.action)).toEqual(["update", "create"]);
    expect(items[0].changedFields).toEqual(["年齢", "性格"]);
    expect(items[0].thumbnailUrl).toBeNull();
  });

  it("差分：変わった項目だけを前後で返し、長文は文字単位の差分を付ける", async () => {
    const h = await latest(charId);
    const d = await hist.getHistory(userA, h.id);
    expect(d.diff.map((x) => [x.label, x.before, x.after])).toEqual([
      ["年齢", null, "17"],
      ["性格", "負けず嫌い。", "負けず嫌いだが面倒見がよい。"],
    ]);
    const seg = d.diff[1].segments ?? [];
    expect(
      seg
        .filter((s) => s.type === "added")
        .map((s) => s.text)
        .join(""),
    ).toBe("だが面倒見がよい");
    expect(d.unchanged).toContain("名前");
    expect(d.canRestore).toBe(true);
  });

  it("更新の前に戻すと内容が戻り、その戻し自体も履歴に残る", async () => {
    const h = await latest(charId);
    await hist.restoreHistory(userA, h.id);
    const c = await chars.getCharacter(userA, charId);
    expect([c.personality, c.age]).toEqual(["負けず嫌い。", null]);
    const r = await latest(charId);
    expect(r.action).toBe("restore");
    expect(r.changedFields).toEqual(["年齢", "性格"]);
  });

  it("作成の履歴からは戻せない", async () => {
    const created = (await hist.listHistories(userA, { ...page, targetId: charId })).items.find(
      (i) => i.action === "create",
    );
    if (!created) throw new Error("作成の履歴がありません");
    expect((await hist.getHistory(userA, created.id)).canRestore).toBe(false);
    await expect(hist.restoreHistory(userA, created.id)).rejects.toBeInstanceOf(ConflictError);
  });

  it("削除したキャラは、削除の履歴から同じIDで作り直せる。更新の履歴からは戻せない", async () => {
    const update = (await hist.listHistories(userA, { ...page, targetId: charId })).items.find(
      (i) => i.action === "update",
    );
    await chars.deleteCharacter(userA, charId);
    if (!update) throw new Error("更新の履歴がありません");
    expect((await hist.getHistory(userA, update.id)).canRestore).toBe(false);
    await expect(hist.restoreHistory(userA, update.id)).rejects.toBeInstanceOf(ConflictError);

    const del = await latest(charId);
    expect(del.action).toBe("delete");
    const dd = await hist.getHistory(userA, del.id);
    expect(dd.canRestore).toBe(true);
    expect(dd.diff.find((x) => x.label === "タグ")?.before).toBe("主人公");
    await hist.restoreHistory(userA, del.id);
    const back = await chars.getCharacter(userA, charId);
    expect([back.name, back.personality, back.tags.map((t) => t.name)]).toEqual([
      "キャラクター01",
      "負けず嫌い。",
      ["主人公"],
    ]);
    // 二度目は戻せない（もうある）
    await expect(hist.restoreHistory(userA, del.id)).rejects.toBeInstanceOf(ConflictError);
  });

  it("当時のタグが消えていると戻せない（409）", async () => {
    const t2 = await tags.createTag(userA, { name: "一時的", category: null });
    await chars.updateCharacter(userA, charId, characterUpdateSchema.parse({ tagIds: [t2.id] }));
    await chars.updateCharacter(userA, charId, characterUpdateSchema.parse({ tagIds: [] }));
    const h = await latest(charId); // tagIds: [] にした更新（前は「一時的」）
    await tags.deleteTag(userA, t2.id);
    await expect(hist.restoreHistory(userA, h.id)).rejects.toThrow("「一時的」");
  });

  it("用語：親・関連キャラの変更が名前で表示され、戻せる。並び順だけの変更は項目に出ない", async () => {
    const world = await terms.createTerm(userA, termCreateSchema.parse({ name: "世界" }));
    const town = await terms.createTerm(
      userA,
      termCreateSchema.parse({ name: "町", characterIds: [charId] }),
    );
    await terms.updateTerm(
      userA,
      town.id,
      termUpdateSchema.parse({ parentId: world.id, description: "港町" }),
    );
    const h = await latest(town.id);
    const d = await hist.getHistory(userA, h.id);
    expect(d.diff.map((x) => [x.label, x.before, x.after])).toEqual([
      ["説明", null, "港町"],
      ["親の用語", null, "世界"],
    ]);
    await hist.restoreHistory(userA, h.id);
    const t = await terms.getTerm(userA, town.id);
    expect([t.parentId, t.description, t.characters.map((c) => c.name)]).toEqual([
      null,
      null,
      ["キャラクター01"],
    ]);

    // 削除して戻す
    await terms.deleteTerm(userA, town.id);
    await hist.restoreHistory(userA, (await latest(town.id)).id);
    expect((await terms.getTerm(userA, town.id)).name).toBe("町");
  });

  it("絞り込み（種類・期間）と、他人の履歴が見えないこと", async () => {
    const onlyTerms = await hist.listHistories(userA, { ...page, targetType: "term" });
    expect(onlyTerms.items.every((i) => i.targetType === "term")).toBe(true);
    const future = await hist.listHistories(userA, { ...page, since: new Date(Date.now() + 60_000) });
    expect(future.total).toBe(0);
    expect(sinceOf("all")).toBeUndefined();
    expect(sinceOf("today", new Date("2026-12-07T01:00:00Z"))?.toISOString()).toBe(
      "2026-12-06T15:00:00.000Z",
    );

    const mine = (await hist.listHistories(userA, page)).items[0];
    expect((await hist.listHistories(userB, page)).total).toBe(0);
    await expect(hist.getHistory(userB, mine.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(hist.restoreHistory(userB, mine.id)).rejects.toBeInstanceOf(NotFoundError);
  });
});
