CREATE TABLE `feedback_items` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text,
	`kind` text NOT NULL,
	`message` text,
	`rating` integer,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `feedback_kind_idx` ON `feedback_items` (`kind`,`created_at`);
--> statement-breakpoint
CREATE TABLE `idea_votes` (
	`idea_id` text NOT NULL,
	`student_id` text NOT NULL,
	PRIMARY KEY(`idea_id`, `student_id`),
	FOREIGN KEY (`idea_id`) REFERENCES `feedback_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
