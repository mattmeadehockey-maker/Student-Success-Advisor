CREATE TABLE `health_events` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`ok` integer NOT NULL,
	`source` text NOT NULL,
	`detail` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `health_kind_created_idx` ON `health_events` (`kind`,`created_at`);
