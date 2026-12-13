CREATE TABLE `schools` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'pilot' NOT NULL,
	`advisor_view_enabled` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `schools_name_unique` ON `schools` (lower("name"));
--> statement-breakpoint
ALTER TABLE `students` ADD `school_id` text REFERENCES schools(id);
--> statement-breakpoint
ALTER TABLE `invites` ADD `school_id` text REFERENCES schools(id);
--> statement-breakpoint
INSERT INTO `schools` (`id`, `name`, `status`, `advisor_view_enabled`) VALUES ('babson-college', 'Babson College', 'pilot', 0);
