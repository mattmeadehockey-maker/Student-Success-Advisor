CREATE TABLE `cost_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`month` text NOT NULL,
	`label` text NOT NULL,
	`cents` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cost_month_idx` ON `cost_entries` (`month`);
