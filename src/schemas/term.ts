import { z } from "zod";
import { idListSchema, optionalText } from "@/schemas/common";

// 用語（世界観・用語集）の入力検証（F-05、API設計書 4.4、テーブル設計書 T07）

const fields = {
  name: z
    .string("用語名を入力してください")
    .trim()
    .min(1, "用語名を入力してください")
    .max(100, "100文字以内で入力してください"),
  description: optionalText(20000),
  /** 親の用語。null（または省略）なら一番上の階層 */
  parentId: z
    .uuid("IDの形式が正しくありません")
    .nullish()
    .transform((v) => v ?? null),
  /** 同じ親の中での並び順（0始まり）。省略したら一番後ろ */
  sortOrder: z
    .number("数値で指定してください")
    .int("整数で指定してください")
    .min(0, "0以上で指定してください"),
  characterIds: idListSchema(100),
};

export const termCreateSchema = z.object({
  ...fields,
  sortOrder: fields.sortOrder.optional(),
  characterIds: fields.characterIds.default([]),
});

export const termUpdateSchema = z
  .object(fields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "変更する項目を指定してください");

export type TermCreateInput = z.infer<typeof termCreateSchema>;
export type TermUpdateInput = z.infer<typeof termUpdateSchema>;
