import { z } from "zod";
import { pagingSchema } from "@/schemas/common";

// 変更履歴の一覧の条件（API設計書 4.11 H01）

export const HISTORY_PERIODS = { today: "今日", "7d": "7日", "30d": "30日", all: "すべての期間" } as const;

export const historyListQuerySchema = pagingSchema.extend({
  targetType: z.enum(["character", "term"]).optional().catch(undefined),
  targetId: z.uuid().optional().catch(undefined),
  period: z.enum(["today", "7d", "30d", "all"]).default("all").catch("all"),
});

export type HistoryListQuery = z.infer<typeof historyListQuerySchema>;

/** 期間を「この日時より後」に直す。今日は、日本時間のその日の0時から */
export function sinceOf(period: HistoryListQuery["period"], now = new Date()): Date | undefined {
  if (period === "all") return undefined;
  if (period === "today") {
    const jst = new Date(now.getTime() + 9 * 3600_000);
    jst.setUTCHours(0, 0, 0, 0);
    return new Date(jst.getTime() - 9 * 3600_000);
  }
  return new Date(now.getTime() - (period === "7d" ? 7 : 30) * 86400_000);
}
