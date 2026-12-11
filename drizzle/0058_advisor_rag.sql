CREATE TABLE `ai_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`student_key` text NOT NULL,
	`student_id` text,
	`day` text NOT NULL,
	`feature` text NOT NULL,
	`model` text NOT NULL,
	`calls` integer DEFAULT 0 NOT NULL,
	`prompt_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`thinking_tokens` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_usage_key_idx` ON `ai_usage` (`student_key`,`day`,`feature`,`model`);
--> statement-breakpoint
CREATE INDEX `ai_usage_day_idx` ON `ai_usage` (`day`);
--> statement-breakpoint
CREATE TABLE `knowledge_vectors` (
	`chunk_id` text PRIMARY KEY NOT NULL,
	`model` text NOT NULL,
	`vector` blob NOT NULL,
	FOREIGN KEY (`chunk_id`) REFERENCES `knowledge_chunks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `library_docs` ADD `follow_links` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `library_docs` ADD `fetched_at` integer;
--> statement-breakpoint
CREATE TABLE `school_dates` (
	`id` text PRIMARY KEY NOT NULL,
	`doc_id` text NOT NULL,
	`school` text,
	`date` text NOT NULL,
	`end_date` text,
	`title` text NOT NULL,
	`kind` text NOT NULL,
	FOREIGN KEY (`doc_id`) REFERENCES `library_docs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `school_dates_date_idx` ON `school_dates` (`date`);
