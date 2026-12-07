-- テーマは「light（黄色ポップ）」と「dark（深緑のフィルム）」の2つにする。標準は light
ALTER TABLE "user_settings" DROP CONSTRAINT "user_settings_theme_check";
UPDATE "user_settings" SET "theme" = 'light' WHERE "theme" NOT IN ('dark', 'light') OR "theme" = 'dark';
ALTER TABLE "user_settings" ALTER COLUMN "theme" SET DEFAULT 'light';
ALTER TABLE "user_settings"
  ADD CONSTRAINT "user_settings_theme_check"
  CHECK ("theme" IN ('dark', 'light'));
