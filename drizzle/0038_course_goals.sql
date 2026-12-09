ALTER TABLE `courses` ADD `goal_set_at` integer;
--> statement-breakpoint
UPDATE `courses` SET `goal_set_at` = unixepoch() * 1000 WHERE `target_grade` <> 'A';
