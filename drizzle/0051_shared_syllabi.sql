CREATE TABLE `shared_syllabi` (
	`id` text PRIMARY KEY NOT NULL,
	`school` text NOT NULL,
	`code_key` text NOT NULL,
	`term_key` text NOT NULL,
	`setup_json` text NOT NULL,
	`confirmed_count` integer DEFAULT 1 NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shared_syllabi_unique` ON `shared_syllabi` (`school`,`code_key`,`term_key`);
