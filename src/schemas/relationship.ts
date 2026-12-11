import { z } from "zod";
import { optionalText } from "@/schemas/common";

// 相関図（F-07、API R01〜R05）の入力検証

export const RELATION_TYPES = ["family", "friend", "lover", "rival", "enemy", "other"] as const;
export type RelationType = (typeof RELATION_TYPES)[number];
export const RELATION_LABEL: Record<RelationType, string> = {
  family: "家族",
  friend: "友人",
  lover: "恋人",
  rival: "ライバル",
  enemy: "敵",
  other: "その他",
};

const label = z.string().trim().min(1, "ラベルを入力してください").max(50, "50文字以内で入力してください");

export const relationshipCreateSchema = z
  .object({
    fromCharacterId: z.uuid("キャラを選んでください"),
    toCharacterId: z.uuid("キャラを選んでください"),
    relationType: z.enum(RELATION_TYPES).default("other"),
    label,
    isBidirectional: z.boolean().default(false),
    note: optionalText(2000),
  })
  .refine((v) => v.fromCharacterId !== v.toCharacterId, {
    path: ["toCharacterId"],
    message: "同じキャラ同士はつなげません",
  });

export const relationshipUpdateSchema = z
  .object({
    relationType: z.enum(RELATION_TYPES),
    label,
    isBidirectional: z.boolean(),
    note: optionalText(2000),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "変更する項目を指定してください");

export const nodePositionsSchema = z.object({
  positions: z
    .array(
      z.object({
        characterId: z.uuid(),
        x: z.number().min(-20000).max(20000),
        y: z.number().min(-20000).max(20000),
      }),
    )
    .min(1)
    .max(500),
});

export type RelationshipCreateInput = z.infer<typeof relationshipCreateSchema>;
export type RelationshipUpdateInput = z.infer<typeof relationshipUpdateSchema>;
