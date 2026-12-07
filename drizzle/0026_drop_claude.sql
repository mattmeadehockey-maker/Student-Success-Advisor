UPDATE `plan_snapshots` SET `writer` = 'gemini' WHERE `writer` = 'claude';--> statement-breakpoint
ALTER TABLE `student_integrations` DROP COLUMN `anthropic_key_enc`;