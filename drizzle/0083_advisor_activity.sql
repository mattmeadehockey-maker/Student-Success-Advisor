CREATE TABLE `advisor_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`institution_id` text NOT NULL,
	`advisor_account_id` text,
	`kind` text NOT NULL,
	`about_student_id` text,
	`text` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`advisor_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`about_student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `advisor_activity_inst_idx` ON `advisor_activity` (`institution_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `advisor_activity_advisor_idx` ON `advisor_activity` (`advisor_account_id`,`kind`,`created_at`);
