ALTER TABLE `student_integrations` ADD `canvas_touched` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `student_integrations` ADD `anthropic_key_enc` text;--> statement-breakpoint
-- Rows that exist so far were made by saving a Canvas connection.
UPDATE `student_integrations` SET `canvas_touched` = 1;
