CREATE TABLE `plan_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`recommendation_key` text NOT NULL,
	`status` text NOT NULL,
	`task_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_feedback_student_key_idx` ON `plan_feedback` (`student_id`,`recommendation_key`);--> statement-breakpoint
CREATE TABLE `plan_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`time_frame` text NOT NULL,
	`period_key` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`input_hash` text NOT NULL,
	`signals` text NOT NULL,
	`candidates` text NOT NULL,
	`recommendations` text NOT NULL,
	`writer` text DEFAULT 'template' NOT NULL,
	`model` text,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `plan_snapshots_student_idx` ON `plan_snapshots` (`student_id`,`time_frame`,`created_at`);--> statement-breakpoint
ALTER TABLE `journal_entries` ADD `event_start` text;--> statement-breakpoint
ALTER TABLE `journal_entries` ADD `event_end` text;