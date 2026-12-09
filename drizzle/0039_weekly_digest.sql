CREATE TABLE `digest_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`token` text NOT NULL,
	`last_sent_at` integer,
	`snapshot` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `digest_settings_student_unique` ON `digest_settings` (`student_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `digest_settings_token_unique` ON `digest_settings` (`token`);
