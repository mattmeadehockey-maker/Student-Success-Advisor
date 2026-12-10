ALTER TABLE `notifications` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `dismissed_warnings` ADD `cleared_at` integer;
