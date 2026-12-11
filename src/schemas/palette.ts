import { z } from "zod";
import { idListSchema } from "@/schemas/common";

// カラーパレット（F-10、API P01〜P05）の入力検証

export const PALETTE_USAGES = ["skin", "hair", "eye", "costume", "other"] as const;
export type PaletteUsage = (typeof PALETTE_USAGES)[number];
export const USAGE_LABEL: Record<PaletteUsage, string> = {
  skin: "肌",
  hair: "髪",
  eye: "瞳",
  costume: "衣装",
  other: "その他",
};
/** 1キャラに登録できる色の数 */
export const MAX_PALETTE_COLORS = 40;

const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "#RRGGBB の形で入力してください（例：#C9D6FF）")
  .transform((v) => v.toUpperCase());

const name = z
  .string()
  .trim()
  .max(50, "50文字以内で入力してください")
  .transform((v) => v || null)
  .nullable();

export const paletteColorCreateSchema = z.object({
  hex,
  name: name.default(null),
  usage: z.enum(PALETTE_USAGES).default("other"),
});

export const paletteColorUpdateSchema = z
  .object({ hex, name, usage: z.enum(PALETTE_USAGES) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "変更する項目を指定してください");

export const paletteOrderSchema = z.object({ ids: idListSchema(MAX_PALETTE_COLORS) });

export type PaletteColorCreateInput = z.infer<typeof paletteColorCreateSchema>;
export type PaletteColorUpdateInput = z.infer<typeof paletteColorUpdateSchema>;
