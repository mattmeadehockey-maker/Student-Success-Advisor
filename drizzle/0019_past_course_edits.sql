ALTER TABLE `transcript_courses` ADD `notes` text;--> statement-breakpoint
ALTER TABLE `transcript_courses` ADD `manual` integer DEFAULT false NOT NULL;