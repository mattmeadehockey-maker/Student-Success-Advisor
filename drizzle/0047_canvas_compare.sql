ALTER TABLE `daily_stats` ADD `canvas_compared` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `daily_stats` ADD `canvas_differs` integer DEFAULT 0 NOT NULL;
