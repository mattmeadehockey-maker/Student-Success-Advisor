CREATE TABLE `sso_identities` (
	`id` text PRIMARY KEY NOT NULL,
	`school_id` text NOT NULL,
	`subject` text NOT NULL,
	`account_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sso_identities_school_subject_unique` ON `sso_identities` (`school_id`,`subject`);
--> statement-breakpoint
CREATE UNIQUE INDEX `sso_identities_account_unique` ON `sso_identities` (`account_id`);
