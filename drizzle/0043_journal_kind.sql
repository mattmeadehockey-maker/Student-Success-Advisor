ALTER TABLE `journal_entries` ADD `kind` text DEFAULT 'note' NOT NULL;
--> statement-breakpoint
ALTER TABLE `journal_entries` ADD `habit_id` text;
