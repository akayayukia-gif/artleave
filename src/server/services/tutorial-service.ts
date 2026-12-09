import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { characterCreateSchema } from "@/schemas/character";
import { illustrationUploadSchema } from "@/schemas/illustration";
import { tagCreateSchema } from "@/schemas/tag";
import { termCreateSchema } from "@/schemas/term";
import { db } from "@/server/db";
import { createCharacter, deleteCharacter } from "@/server/services/character-service";
import { uploadIllustrations } from "@/server/services/illustration-service";
import { createTag, deleteTag } from "@/server/services/tag-service";
import { createTerm, deleteTerm } from "@/server/services/term-service";
import { removeFiles } from "@/server/storage";

// 初回チュートリアル：サンプル（キャラ・タグ・用語）を入れて吹き出しで案内し、終わったら消す。
// サンプルの絵は public/tutorial/sample.jpg（本人のイラスト）。

const sampleSchema = z.object({
  characterId: z.string(),
  tagId: z.string(),
  /** 親から順に：桜ヶ丘高校、2年A組、美術部 */
  termIds: z.array(z.string()),
});
export type TutorialSample = z.infer<typeof sampleSchema>;

export type TutorialState =
  | { active: false }
  | { active: true; sample: { characterId: string; termId: string } | null };

const SAMPLE_IMAGE = path.join(process.cwd(), "public", "tutorial", "sample.jpg");

/** レイアウトで使う：チュートリアル中か、サンプルはどれか */
export async function getTutorialState(userId: string): Promise<TutorialState> {
  const s = await db.userSetting.findUnique({
    where: { userId },
    select: { tutorialDoneAt: true, tutorialSample: true },
  });
  if (!s || s.tutorialDoneAt) return { active: false };
  const sample = sampleSchema.safeParse(s.tutorialSample);
  return {
    active: true,
    sample: sample.success ? { characterId: sample.data.characterId, termId: sample.data.termIds[0] } : null,
  };
}

/**
 * サンプルを入れる（まだ入っていなければ）。同時に呼ばれても1回分しか作らないよう、設定の行をロックする。
 */
export async function startTutorial(userId: string): Promise<TutorialState> {
  const claimed = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ tutorial_done_at: Date | null; tutorial_sample: unknown }[]>`
      SELECT tutorial_done_at, tutorial_sample FROM user_settings WHERE user_id = ${userId}::uuid FOR UPDATE`;
    const row = rows[0];
    if (!row || row.tutorial_done_at || row.tutorial_sample) return false;
    // 作っている途中であることを先に記録して、二重に作らないようにする
    await tx.userSetting.update({ where: { userId }, data: { tutorialSample: { creating: true } } });
    return true;
  });
  if (!claimed) return getTutorialState(userId);

  try {
    const tag = await createTag(userId, tagCreateSchema.parse({ name: "サンプル" }));
    const school = await createTerm(userId, termCreateSchema.parse({ name: "桜ヶ丘高校" }));
    const klass = await createTerm(userId, termCreateSchema.parse({ name: "2年A組", parentId: school.id }));
    const club = await createTerm(userId, termCreateSchema.parse({ name: "美術部" }));
    const character = await createCharacter(
      userId,
      characterCreateSchema.parse({ name: "サンプル", tagIds: [tag.id], termIds: [klass.id, club.id] }),
    );
    try {
      const image = await readFile(SAMPLE_IMAGE);
      await uploadIllustrations(
        userId,
        character.id,
        [new Uint8Array(image)],
        illustrationUploadSchema.parse({ kindLabel: "メインイラスト" }),
      );
    } catch (e) {
      console.error("[tutorial] サンプルの絵を入れられませんでした", e);
    }
    const sample: TutorialSample = {
      characterId: character.id,
      tagId: tag.id,
      termIds: [school.id, klass.id, club.id],
    };
    await db.userSetting.update({
      where: { userId },
      data: { tutorialSample: sample as unknown as Prisma.InputJsonValue },
    });
  } catch (e) {
    // 失敗したらチュートリアルは出さない（ふつうに使えるようにする）
    console.error("[tutorial] サンプルを作れませんでした", e);
    await finishTutorial(userId);
  }
  return getTutorialState(userId);
}

/** 終える（とばす）：サンプルと、その変更履歴を消す */
export async function finishTutorial(userId: string): Promise<void> {
  const s = await db.userSetting.findUnique({ where: { userId }, select: { tutorialSample: true } });
  const sample = sampleSchema.safeParse(s?.tutorialSample);
  if (sample.success) {
    const { characterId, tagId, termIds } = sample.data;
    const ignore = () => undefined;
    const { filePaths } = await deleteCharacter(userId, characterId).catch(() => ({
      filePaths: [] as string[],
    }));
    await removeFiles(filePaths);
    await deleteTag(userId, tagId).catch(ignore);
    // 子から消す（親を先に消すと、子があるので消せない）
    for (const id of [...termIds].reverse()) await deleteTerm(userId, id).catch(ignore);
    await db.changeHistory.deleteMany({
      where: { userId, targetId: { in: [characterId, tagId, ...termIds] } },
    });
  }
  await db.userSetting.update({
    where: { userId },
    data: { tutorialDoneAt: new Date(), tutorialSample: Prisma.DbNull },
  });
}

/** 設定から、もう一度見る */
export async function restartTutorial(userId: string): Promise<void> {
  await finishTutorial(userId);
  await db.userSetting.update({
    where: { userId },
    data: { tutorialDoneAt: null, tutorialSample: Prisma.DbNull },
  });
}
