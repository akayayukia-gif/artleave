-- エピソード（F-06）をやめ、「絵の軌跡」に置き換える：イラストに描いた日と、そのとき意識したことを持たせる

DROP TABLE "episode_terms";
DROP TABLE "episode_characters";
DROP TABLE "episodes";

DELETE FROM "change_histories" WHERE "target_type" = 'episode';
ALTER TABLE "change_histories" DROP CONSTRAINT "change_histories_target_type_check";
ALTER TABLE "change_histories"
  ADD CONSTRAINT "change_histories_target_type_check"
  CHECK ("target_type" IN ('character', 'term', 'relationship', 'palette_color', 'tag'));

DELETE FROM "consistency_checks" WHERE "target_type" = 'episode';
ALTER TABLE "consistency_checks" DROP CONSTRAINT "consistency_checks_target_type_check";
ALTER TABLE "consistency_checks"
  ADD CONSTRAINT "consistency_checks_target_type_check"
  CHECK ("target_type" IN ('character', 'term'));

ALTER TABLE "illustrations" ADD COLUMN "drawn_on" DATE;
ALTER TABLE "illustrations" ADD COLUMN "note" VARCHAR(2000);
CREATE INDEX "illustrations_drawn_on_idx" ON "illustrations"("drawn_on");
