-- 初回チュートリアル（サンプル入りの吹き出し案内）
ALTER TABLE "user_settings" ADD COLUMN "tutorial_done_at" TIMESTAMPTZ;
ALTER TABLE "user_settings" ADD COLUMN "tutorial_sample" JSONB;
-- すでに使っている人には出さない
UPDATE "user_settings" SET "tutorial_done_at" = CURRENT_TIMESTAMP;
