import "server-only";
import { isUuid } from "@/schemas/common";
import { db } from "@/server/db";
import { illustrationFileUrl } from "@/server/services/illustration-service";

// 絵の軌跡（F-06）：全キャラのイラストを、描いた日の順に並べる。
// 描いた日が空のイラストは、アップロードした日（日本時間）で並べる。

export type JourneyItem = {
  id: string;
  /** 並べるのに使う日（YYYY-MM-DD） */
  date: string;
  /** 描いた日が入っているか（false ならアップロード日） */
  dated: boolean;
  drawnOn: string | null;
  note: string | null;
  kindLabel: string;
  thumbUrl: string;
  displayUrl: string;
  width: number;
  height: number;
  character: { id: string; name: string };
};

export type JourneyOrder = "asc" | "desc";

const jstDate = (d: Date) => new Date(d.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);

export async function listJourney(
  userId: string,
  opts: { order?: JourneyOrder; characterId?: string } = {},
): Promise<JourneyItem[]> {
  const characterId = opts.characterId && isUuid(opts.characterId) ? opts.characterId : undefined;
  const rows = await db.illustration.findMany({
    where: { character: { userId }, ...(characterId ? { characterId } : {}) },
    select: {
      id: true,
      kindLabel: true,
      drawnOn: true,
      note: true,
      width: true,
      height: true,
      createdAt: true,
      updatedAt: true,
      character: { select: { id: true, name: true } },
    },
  });
  const items = rows.map((r) => {
    const drawnOn = r.drawnOn ? r.drawnOn.toISOString().slice(0, 10) : null;
    return {
      id: r.id,
      date: drawnOn ?? jstDate(r.createdAt),
      dated: drawnOn !== null,
      drawnOn,
      note: r.note,
      kindLabel: r.kindLabel,
      thumbUrl: illustrationFileUrl(r.id, "thumb", r.updatedAt),
      displayUrl: illustrationFileUrl(r.id, "display", r.updatedAt),
      width: r.width,
      height: r.height,
      character: r.character,
      createdAt: r.createdAt,
    };
  });
  const dir = opts.order === "desc" ? -1 : 1;
  items.sort((a, b) => dir * (a.date.localeCompare(b.date) || a.createdAt.getTime() - b.createdAt.getTime()));
  return items.map(({ createdAt: _c, ...rest }) => rest);
}
