import { z } from "zod";
import { idListSchema, optionalText } from "@/schemas/common";

// 資料ボード（F-11）の入力検証。座標・大きさはボード上のピクセル（拡大率100%のとき）

export const NOTE_COLORS = ["pink", "cyan", "orange", "lime", "lilac"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

const coord = z.number().int("整数で指定してください").min(-20000).max(20000);
const size = z.number().int("整数で指定してください").min(40, "小さすぎます").max(4000, "大きすぎます");

export const boardNameSchema = z
  .string()
  .trim()
  .min(1, "ボードの名前を入力してください")
  .max(100, "100文字以内で入力してください");

export const boardCreateSchema = z.object({
  name: boardNameSchema,
  characterIds: idListSchema(100).default([]),
});

export const boardUpdateSchema = z
  .object({
    name: boardNameSchema.optional(),
    characterIds: idListSchema(100).optional(),
  })
  .refine((v) => v.name !== undefined || v.characterIds !== undefined, "変更する項目がありません");

/** 付箋・リンクの URL。http(s) だけを受け付ける */
const urlSchema = z
  .string()
  .trim()
  .max(2000, "2000文字以内で入力してください")
  .pipe(z.url({ protocol: /^https?$/, message: "http:// か https:// で始まるURLを入力してください" }));

const position = {
  x: coord,
  y: coord,
  width: size,
  height: size,
  rotation: z.number().min(-180).max(180).default(0),
};

export const boardItemCreateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("note"),
    ...position,
    color: z.enum(NOTE_COLORS).default("pink"),
    text: optionalText(2000),
  }),
  z.object({
    kind: z.literal("link"),
    ...position,
    url: urlSchema,
    title: optionalText(200),
  }),
]);

export const boardItemUpdateSchema = z
  .object({
    x: coord,
    y: coord,
    width: size,
    height: size,
    rotation: z.number().min(-180).max(180),
    /** 重なり順：front＝いちばん手前へ、back＝いちばん奥へ */
    order: z.enum(["front", "back"]),
    color: z.enum(NOTE_COLORS),
    text: optionalText(2000),
    url: urlSchema,
    title: optionalText(200),
  })
  .partial();

export type BoardCreateInput = z.infer<typeof boardCreateSchema>;
export type BoardUpdateInput = z.infer<typeof boardUpdateSchema>;
export type BoardItemCreateInput = z.infer<typeof boardItemCreateSchema>;
export type BoardItemUpdateInput = z.infer<typeof boardItemUpdateSchema>;
