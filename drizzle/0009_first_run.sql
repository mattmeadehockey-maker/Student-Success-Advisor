ALTER TABLE `students` ADD `timezone_set` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `students` ADD `setup_hidden` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- Everyone who exists already is set up; only accounts made from now on see the first-run steps.
UPDATE `students` SET `timezone_set` = 1, `setup_hidden` = 1;
