CREATE TABLE `assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`category_id` text,
	`title` text NOT NULL,
	`due_at` integer,
	`points_possible` real DEFAULT 0 NOT NULL,
	`score` real,
	`status` text DEFAULT 'upcoming' NOT NULL,
	`is_extra_credit` integer DEFAULT false NOT NULL,
	`never_drop` integer DEFAULT false NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`canvas_assignment_id` text,
	`estimated_hours` real,
	`graded_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `grading_categories`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `assignments_course_idx` ON `assignments` (`course_id`);--> statement-breakpoint
CREATE INDEX `assignments_due_idx` ON `assignments` (`due_at`);--> statement-breakpoint
CREATE TABLE `courses` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`name` text NOT NULL,
	`code` text NOT NULL,
	`term` text NOT NULL,
	`term_start_date` text NOT NULL,
	`instructor` text,
	`canvas_course_id` text,
	`target_grade` text DEFAULT 'A' NOT NULL,
	`grading_mode` text DEFAULT 'weighted' NOT NULL,
	`color` text DEFAULT '#6366f1' NOT NULL,
	`canvas_current_score` real,
	`canvas_score_synced_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `courses_student_idx` ON `courses` (`student_id`);--> statement-breakpoint
CREATE TABLE `grade_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`description` text NOT NULL,
	`source_quote` text,
	`source` text DEFAULT 'syllabus' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `grade_scale_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`letter` text NOT NULL,
	`min_percent` real NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scale_course_letter_idx` ON `grade_scale_entries` (`course_id`,`letter`);--> statement-breakpoint
CREATE TABLE `grading_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`name` text NOT NULL,
	`weight` real DEFAULT 0 NOT NULL,
	`drop_lowest` integer DEFAULT 0 NOT NULL,
	`notes` text,
	`canvas_group_id` text,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `categories_course_idx` ON `grading_categories` (`course_id`);--> statement-breakpoint
CREATE TABLE `key_dates` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`title` text NOT NULL,
	`date` text NOT NULL,
	`type` text DEFAULT 'other' NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `review_items` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`course_id` text,
	`kind` text NOT NULL,
	`message` text NOT NULL,
	`payload` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `students` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`timezone` text DEFAULT 'America/New_York' NOT NULL,
	`daily_hours_cap` real DEFAULT 3 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `syllabus_docs` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`file_path` text NOT NULL,
	`raw_extraction_json` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`confirmed_at` integer,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`source` text NOT NULL,
	`last_synced_at` integer,
	`last_error` text,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sync_student_source_idx` ON `sync_state` (`student_id`,`source`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`assignment_id` text,
	`title` text NOT NULL,
	`scheduled_for` text NOT NULL,
	`estimated_minutes` integer DEFAULT 30 NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `tasks_day_idx` ON `tasks` (`scheduled_for`);