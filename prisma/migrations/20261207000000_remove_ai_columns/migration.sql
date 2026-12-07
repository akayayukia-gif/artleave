-- AIを使わない方針にしたため、AIチェック（Gemini）用の列を消す。
-- 矛盾チェック（F-16）は自作のルールチェックだけにし、「ルールは完了・AIは失敗」を表す partial の代わりに failed を使う。

ALTER TABLE "user_settings"
  DROP COLUMN "ai_check_enabled",
  DROP COLUMN "ai_check_consented_at";

ALTER TABLE "consistency_checks"
  DROP COLUMN "use_ai",
  DROP COLUMN "ai_error";

UPDATE "consistency_checks" SET "status" = 'failed' WHERE "status" = 'partial';

ALTER TABLE "consistency_checks"
  DROP CONSTRAINT "consistency_checks_status_check",
  ADD CONSTRAINT "consistency_checks_status_check"
  CHECK ("status" IN ('pending', 'running', 'completed', 'failed'));
