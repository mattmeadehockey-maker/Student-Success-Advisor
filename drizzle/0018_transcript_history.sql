CREATE TABLE `transcript_courses` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`term_id` text NOT NULL,
	`code` text NOT NULL,
	`title` text NOT NULL,
	`display_name` text,
	`grade` text,
	`grade_type` text DEFAULT 'letter' NOT NULL,
	`credits_attempted` real DEFAULT 0 NOT NULL,
	`credits_earned` real DEFAULT 0 NOT NULL,
	`grade_points` real,
	`position` integer DEFAULT 0 NOT NULL,
	`source_line` text,
	`matched_course_id` text,
	`grade_choice` text,
	`grade_override` text,
	`credits_choice` text,
	`credits_override` real,
	`decided_at` integer,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`term_id`) REFERENCES `transcript_terms`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`matched_course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `transcript_courses_student_idx` ON `transcript_courses` (`student_id`);--> statement-breakpoint
CREATE INDEX `transcript_courses_term_idx` ON `transcript_courses` (`term_id`);--> statement-breakpoint
CREATE INDEX `transcript_courses_match_idx` ON `transcript_courses` (`matched_course_id`);--> statement-breakpoint
CREATE TABLE `transcript_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`file_name` text DEFAULT 'transcript.pdf' NOT NULL,
	`status` text DEFAULT 'extracting' NOT NULL,
	`error` text,
	`model` text,
	`raw_extraction_json` text,
	`program` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`applied_at` integer,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `transcript_imports_student_idx` ON `transcript_imports` (`student_id`);--> statement-breakpoint
CREATE TABLE `transcript_terms` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`import_id` text NOT NULL,
	`name` text NOT NULL,
	`term_key` text,
	`sort_key` integer DEFAULT 0 NOT NULL,
	`stated_period` text,
	`stated_cumulative` text,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`import_id`) REFERENCES `transcript_imports`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `transcript_terms_student_idx` ON `transcript_terms` (`student_id`);--> statement-breakpoint
CREATE INDEX `transcript_terms_import_idx` ON `transcript_terms` (`import_id`);