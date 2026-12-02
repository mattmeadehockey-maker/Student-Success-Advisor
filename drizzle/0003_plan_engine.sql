CREATE TABLE `subtask_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`assignment_id` text NOT NULL,
	`steps` text NOT NULL,
	`model` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subtask_plans_assignment_id_unique` ON `subtask_plans` (`assignment_id`);--> statement-breakpoint
ALTER TABLE `tasks` ADD `plan_step` text;--> statement-breakpoint
CREATE INDEX `tasks_assignment_step_idx` ON `tasks` (`assignment_id`,`plan_step`);