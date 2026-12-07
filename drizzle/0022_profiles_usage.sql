CREATE TABLE `account_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`school` text,
	`class_year` text,
	`major` text,
	`expected_graduation` text,
	`heard_from` text,
	`heard_from_note` text,
	`completed_at` integer,
	`skipped_at` integer,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_profiles_student_id_unique` ON `account_profiles` (`student_id`);--> statement-breakpoint
CREATE TABLE `usage_events` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`feature` text NOT NULL,
	`day` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usage_student_feature_day_idx` ON `usage_events` (`student_id`,`feature`,`day`);--> statement-breakpoint
CREATE INDEX `usage_day_idx` ON `usage_events` (`day`);