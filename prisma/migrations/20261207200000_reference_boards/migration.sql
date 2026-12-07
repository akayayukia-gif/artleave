-- マネキン（F-11）をやめ、資料ボードに置き換える

-- ===== マネキン・ポーズの削除 =====
DROP TABLE "mannequins";
DROP TABLE "poses";
DELETE FROM "change_histories" WHERE "target_type" = 'mannequin';
ALTER TABLE "change_histories" DROP CONSTRAINT "change_histories_target_type_check";
ALTER TABLE "change_histories"
  ADD CONSTRAINT "change_histories_target_type_check"
  CHECK ("target_type" IN ('character', 'term', 'episode', 'relationship', 'palette_color', 'tag'));

-- ===== 資料ボード =====
CREATE TABLE "boards" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "boards_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "boards_user_id_updated_at_idx" ON "boards"("user_id", "updated_at");
ALTER TABLE "boards" ADD CONSTRAINT "boards_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "board_items" (
    "id" UUID NOT NULL,
    "board_id" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "rotation" REAL NOT NULL DEFAULT 0,
    "z" INTEGER NOT NULL DEFAULT 0,
    "color" VARCHAR(20),
    "text" VARCHAR(2000),
    "url" VARCHAR(2000),
    "title" VARCHAR(200),
    "display_path" VARCHAR(500),
    "thumb_path" VARCHAR(500),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "board_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "board_items_kind_check" CHECK ("kind" IN ('image', 'note', 'link')),
    CONSTRAINT "board_items_size_check" CHECK ("width" BETWEEN 40 AND 4000 AND "height" BETWEEN 40 AND 4000)
);
CREATE INDEX "board_items_board_id_z_idx" ON "board_items"("board_id", "z");
ALTER TABLE "board_items" ADD CONSTRAINT "board_items_board_id_fkey"
  FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "board_characters" (
    "board_id" UUID NOT NULL,
    "character_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "board_characters_pkey" PRIMARY KEY ("board_id", "character_id")
);
CREATE INDEX "board_characters_character_id_idx" ON "board_characters"("character_id");
ALTER TABLE "board_characters" ADD CONSTRAINT "board_characters_board_id_fkey"
  FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "board_characters" ADD CONSTRAINT "board_characters_character_id_fkey"
  FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
