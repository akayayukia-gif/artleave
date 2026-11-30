import { z } from "zod";
import { optionalText } from "@/schemas/common";

// イラスト（F-09、API設計書 4.7 I02・I03）

/** 画面で選べる種類。API では50文字以内の自由な文字列も受け付ける */
export const KIND_LABELS = ["立ち絵", "表情差分", "衣装違い", "その他"] as const;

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
