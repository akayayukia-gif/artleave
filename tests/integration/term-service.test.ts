import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { termCreateSchema, termUpdateSchema } from "@/schemas/term";

// 結合テスト：用語（F-05。実際の PostgreSQL を使う）

const hasDb = Boolean(process.env.DATABASE_URL);
const prefix = `itest-term-${Date.now()}`;

describe.skipIf(!hasDb)("term-service（DB使用）", async () => {
  const { db } = await import("@/server/db");
  const terms = await import("@/server/services/term-service");
  const chars = await import("@/server/services/character-service");
  const { NotFoundError, ConflictError, InvalidInputError } = await import("@/server/errors");

  let userA = "";
  let userB = "";
  let charA = "";
  const blank = { nameKana: null, personality: null, age: null, species: null, faction: null, profile: null };
  const make = (input: Record<string, unknown>, user = userA) =>
    terms.createTerm(user, termCreateSchema.parse(input));
  const names = (list: { name: string }[]) => list.map((t) => t.name);

  beforeAll(async () => {
    const mk = (n: string) =>
      db.user.create({
        data: { email: `${prefix}-${n}@example.com`, passwordHash: "x", displayName: n },
        select: { id: true },
      });
    userA = (await mk("a")).id;
    userB = (await mk("b")).id;
    charA = (await chars.createCharacter(userA, { ...blank, name: "リリア", tagIds: [], termIds: [] })).id;
  });
  afterAll(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  });

  it("親子で登録すると、ツリーと詳細（パンくず・下の階層・関連キャラ）に出る", async () => {
    const world = await make({ name: "世界" });
    const kingdom = await make({ name: "アルディア王国", parentId: world.id });
    const order = await make({
      name: "白銀騎士団",
      parentId: kingdom.id,
      description: "王国を守る",
      characterIds: [charA],
    });
    await make({ name: "王都セレス", parentId: kingdom.id });

    const tree = await terms.listTermTree(userA);
    expect(tree.total).toBe(4);
    expect(names(tree.items)).toEqual(["世界"]);
    expect(names(tree.items[0].children[0].children)).toEqual(["白銀騎士団", "王都セレス"]);
    expect(tree.items[0].children[0].children[0].characterCount).toBe(1);

    const d = await terms.getTerm(userA, order.id);
    expect(names(d.ancestors)).toEqual(["世界", "アルディア王国"]);
    expect(d.characters.map((c) => c.name)).toEqual(["リリア"]);
    expect(d.characters[0].thumbnailUrl).toBeNull();
    expect((await terms.getTerm(userA, kingdom.id)).children.map((c) => c.name)).toEqual([
      "白銀騎士団",
      "王都セレス",
    ]);

    // キャラ詳細の「関連用語」にも出る
    expect((await chars.getCharacter(userA, charA)).terms.map((t) => t.name)).toEqual(["白銀騎士団"]);
  });

  it("並び順を変えると、同じ階層の中で入れ替わる", async () => {
    const tree = await terms.listTermTree(userA);
    const kingdom = tree.items[0].children[0];
    const seres = kingdom.children[1];
    await terms.updateTerm(userA, seres.id, termUpdateSchema.parse({ sortOrder: 0 }));
    const after = (await terms.listTermTree(userA)).items[0].children[0].children;
    expect(names(after)).toEqual(["王都セレス", "白銀騎士団"]);
    expect(after.map((t) => t.sortOrder)).toEqual([0, 1]);
  });

  it("親を変えられる。自分自身や下の階層を親にすると400", async () => {
    const tree = await terms.listTermTree(userA);
    const world = tree.items[0];
    const kingdom = world.children[0];
    const order = kingdom.children.find((t) => t.name === "白銀騎士団");
    if (!order) throw new Error("白銀騎士団がありません");

    await expect(
      terms.updateTerm(userA, world.id, termUpdateSchema.parse({ parentId: order.id })),
    ).rejects.toBeInstanceOf(InvalidInputError);
    await expect(
      terms.updateTerm(userA, kingdom.id, termUpdateSchema.parse({ parentId: kingdom.id })),
    ).rejects.toBeInstanceOf(InvalidInputError);

    // 白銀騎士団を一番上の階層へ
    const moved = await terms.updateTerm(userA, order.id, termUpdateSchema.parse({ parentId: null }));
    expect(moved.ancestors).toEqual([]);
    const after = await terms.listTermTree(userA);
    expect(names(after.items)).toEqual(["世界", "白銀騎士団"]);
    expect(after.items[0].children[0].children.map((t) => t.sortOrder)).toEqual([0]);
  });

  it("下の階層がある用語は消せない（409）。ない用語は消せて、キャラとの紐づけも外れる", async () => {
    const tree = await terms.listTermTree(userA);
    const world = tree.items[0];
    await expect(terms.deleteTerm(userA, world.id)).rejects.toBeInstanceOf(ConflictError);
    const order = tree.items[1];
    await terms.deleteTerm(userA, order.id);
    expect((await chars.getCharacter(userA, charA)).terms).toEqual([]);
    await expect(terms.getTerm(userA, order.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("変更は履歴に残る", async () => {
    const h = await db.changeHistory.findMany({
      where: { userId: userA, targetType: "term" },
      orderBy: { changedAt: "asc" },
    });
    expect(h.map((x) => x.action)).toEqual([
      "create",
      "create",
      "create",
      "create",
      "update",
      "update",
      "delete",
    ]);
  });

  it("他人の用語・キャラは扱えない", async () => {
    const mine = (await terms.listTermTree(userA)).items[0];
    await expect(terms.getTerm(userB, mine.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      terms.updateTerm(userB, mine.id, termUpdateSchema.parse({ name: "x" })),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(terms.deleteTerm(userB, mine.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(make({ name: "x", parentId: mine.id }, userB)).rejects.toBeInstanceOf(InvalidInputError);
    await expect(make({ name: "x", characterIds: [charA] }, userB)).rejects.toBeInstanceOf(InvalidInputError);
    expect((await terms.listTermTree(userB)).total).toBe(0);
    await expect(terms.getTerm(userA, "not-a-uuid")).rejects.toBeInstanceOf(NotFoundError);
  });
});
