import { z } from "zod";
import { optionalText } from "@/schemas/common";

// イラスト（F-09、API設計書 4.7 I02・I03）

/** 画面で選べる種類。API では50文字以内の自由な文字列も受け付ける */
export const KIND_LABELS = ["立ち絵", "表情差分", "衣装違い", "その他"] as const;

/** 時差があっても「今日」を弾かないよう、1日の余裕をみる */
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

const kindLabel = z
  .string("種類を選んでください")
  .trim()
  .min(1, "種類を選んでください")
  .max(50, "50文字以内で入力してください");

export const illustrationUploadSchema = z.object({
  kindLabel,
  caption: optionalText(200),
});

export const illustrationUpdateSchema = z
  .object({
    kindLabel: kindLabel.optional(),
    caption: optionalText(200).optional(),
    /** 描いた日（YYYY-MM-DD）。null で消す。未来の日付は不可 */
    drawnOn: z.iso
      .date("日付は YYYY-MM-DD の形で指定してください")
      .refine((v) => v <= tomorrow(), "未来の日付は指定できません")
      .nullable()
      .optional(),
    /** そのとき意識したこと（絵の軌跡のメモ） */
    note: optionalText(2000).optional(),
    /** 並び順（0始まり）。指定した位置に移し、ほかのイラストを詰め直す */
    sortOrder: z
      .number("数値で指定してください")
      .int("整数で指定してください")
      .min(0, "0以上で指定してください")
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "変更する項目を指定してください");

export const illustrationSizeSchema = z.enum(["thumb", "display", "original"]).catch("display");

export type IllustrationUploadInput = z.infer<typeof illustrationUploadSchema>;
export type IllustrationUpdateInput = z.infer<typeof illustrationUpdateSchema>;
export type IllustrationSize = z.infer<typeof illustrationSizeSchema>;
