ALTER TABLE `students` ADD `onboarding_done_at` integer;--> statement-breakpoint
UPDATE `students` SET `onboarding_done_at` = (unixepoch() * 1000);
