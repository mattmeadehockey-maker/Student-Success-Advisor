ALTER TABLE `schools` ADD `seat_limit` integer;
--> statement-breakpoint
ALTER TABLE `schools` ADD `email_domains` text;
--> statement-breakpoint
ALTER TABLE `schools` ADD `ai_monthly_cap_per_student` integer;
--> statement-breakpoint
CREATE TABLE `school_connections` (
	`id` text PRIMARY KEY NOT NULL,
	`school_id` text NOT NULL,
	`kind` text NOT NULL,
	`config_json` text,
	`secret_enc` text,
	`status` text DEFAULT 'untested' NOT NULL,
	`last_checked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `school_connections_kind_unique` ON `school_connections` (`school_id`,`kind`);
