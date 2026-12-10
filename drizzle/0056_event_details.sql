ALTER TABLE `personal_events` ADD `course_id` text REFERENCES `courses`(`id`) ON DELETE cascade;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `label` text;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `end_date` text;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `start_time` text;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `end_time` text;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `location` text;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `notes` text;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `repeat` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `personal_events` ADD `repeat_until` text;
