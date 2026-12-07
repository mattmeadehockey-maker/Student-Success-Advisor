CREATE TABLE `personal_events` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`title` text NOT NULL,
	`date` text NOT NULL,
	`type` text DEFAULT 'other' NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `personal_events_student_idx` ON `personal_events` (`student_id`,`date`);
