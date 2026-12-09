CREATE TABLE `library_docs` (
	`id` text PRIMARY KEY NOT NULL,
	`school` text,
	`title` text NOT NULL,
	`kind` text NOT NULL,
	`source_url` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `knowledge_chunks` ADD `school` text;
