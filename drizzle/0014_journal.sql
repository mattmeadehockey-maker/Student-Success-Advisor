CREATE TABLE `journal_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`note` text NOT NULL,
	`tag` text NOT NULL,
	`impact` text,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `journal_entries_student_idx` ON `journal_entries` (`student_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `journal_entry_courses` (
	`entry_id` text NOT NULL,
	`course_id` text NOT NULL,
	PRIMARY KEY(`entry_id`, `course_id`),
	FOREIGN KEY (`entry_id`) REFERENCES `journal_entries`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
