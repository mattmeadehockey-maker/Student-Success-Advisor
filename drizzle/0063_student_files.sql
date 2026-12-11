CREATE TABLE `student_files` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`file_path` text NOT NULL,
	`original_name` text NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`status` text DEFAULT 'ready' NOT NULL,
	`error` text,
	`text_chars` integer DEFAULT 0 NOT NULL,
	`shareable` integer DEFAULT 1 NOT NULL,
	`promoted_library_doc_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `student_files_student_idx` ON `student_files` (`student_id`);
