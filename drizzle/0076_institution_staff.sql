CREATE TABLE `institution_staff` (
	`account_id` text PRIMARY KEY NOT NULL,
	`institution_id` text NOT NULL,
	`role` text NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`advises` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`title` text,
	`approved_by_account_id` text,
	`approved_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`approved_by_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `institution_staff_institution_idx` ON `institution_staff` (`institution_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `institution_staff_primary_unique` ON `institution_staff` (`institution_id`) WHERE `is_primary` = 1;
--> statement-breakpoint
INSERT INTO `institution_staff` (`account_id`, `institution_id`, `role`, `advises`, `status`, `approved_at`, `created_at`) SELECT `account_id`, `institution_id`, 'advisor', 1, 'active', `created_at`, `created_at` FROM `school_advisors`;
--> statement-breakpoint
DROP TABLE `school_advisors`;
