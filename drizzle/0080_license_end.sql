ALTER TABLE `institutions` ADD `closing_started_at` integer;
--> statement-breakpoint
ALTER TABLE `institutions` ADD `delete_after` integer;
--> statement-breakpoint
ALTER TABLE `institutions` ADD `closing_notice_day` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `students` ADD `left_at` integer;
--> statement-breakpoint
ALTER TABLE `students` ADD `delete_after` integer;
--> statement-breakpoint
ALTER TABLE `students` ADD `on_leave` integer DEFAULT false NOT NULL;
