CREATE TABLE `canvas_courses` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`canvas_course_id` text NOT NULL,
	`name` text NOT NULL,
	`course_code` text,
	`term_name` text,
	`start_date` text,
	`ignored` integer DEFAULT false NOT NULL,
	`last_seen_at` integer NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `canvas_courses_student_course_idx` ON `canvas_courses` (`student_id`,`canvas_course_id`);--> statement-breakpoint
ALTER TABLE `assignments` ADD `canvas_snapshot` text;--> statement-breakpoint
ALTER TABLE `grading_categories` ADD `canvas_snapshot` text;--> statement-breakpoint
ALTER TABLE `review_items` ADD `target_key` text;--> statement-breakpoint
CREATE INDEX `review_student_target_idx` ON `review_items` (`student_id`,`target_key`);