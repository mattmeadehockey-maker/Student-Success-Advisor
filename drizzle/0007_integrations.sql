CREATE TABLE `student_integrations` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`canvas_base_url` text,
	`canvas_token_enc` text,
	`canvas_ics_url_enc` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `student_integrations_student_id_unique` ON `student_integrations` (`student_id`);