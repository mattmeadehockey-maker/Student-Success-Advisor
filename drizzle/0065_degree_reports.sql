CREATE TABLE `degree_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`file_name` text DEFAULT 'academic-progress.pdf' NOT NULL,
	`status` text DEFAULT 'extracting' NOT NULL,
	`error` text,
	`model` text,
	`progress_json` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `degree_reports_student_idx` ON `degree_reports` (`student_id`);
