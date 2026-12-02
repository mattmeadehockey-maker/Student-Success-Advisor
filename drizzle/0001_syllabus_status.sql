PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_syllabus_docs` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`course_id` text,
	`file_path` text NOT NULL,
	`original_name` text DEFAULT 'syllabus.pdf' NOT NULL,
	`status` text DEFAULT 'extracting' NOT NULL,
	`error` text,
	`model` text,
	`raw_extraction_json` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`confirmed_at` integer,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_syllabus_docs`("id", "student_id", "course_id", "file_path", "raw_extraction_json", "created_at", "confirmed_at", "status") SELECT d."id", c."student_id", d."course_id", d."file_path", d."raw_extraction_json", d."created_at", d."confirmed_at", CASE WHEN d."confirmed_at" IS NULL THEN 'ready' ELSE 'confirmed' END FROM `syllabus_docs` d JOIN `courses` c ON c."id" = d."course_id";--> statement-breakpoint
DROP TABLE `syllabus_docs`;--> statement-breakpoint
ALTER TABLE `__new_syllabus_docs` RENAME TO `syllabus_docs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `syllabus_student_idx` ON `syllabus_docs` (`student_id`);