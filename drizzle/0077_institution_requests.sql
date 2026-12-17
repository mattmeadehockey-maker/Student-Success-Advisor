CREATE TABLE `institution_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`contact_name` text NOT NULL,
	`contact_email` text NOT NULL,
	`contact_role` text,
	`institution_name` text NOT NULL,
	`email_domain` text,
	`approx_students` integer,
	`message` text,
	`status` text DEFAULT 'new' NOT NULL,
	`decline_note` text,
	`institution_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`decided_at` integer,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `institutions` ADD `license_starts_at` integer;
--> statement-breakpoint
ALTER TABLE `institutions` ADD `renews_at` integer;
--> statement-breakpoint
ALTER TABLE `institutions` ADD `price_note` text;
--> statement-breakpoint
ALTER TABLE `institutions` ADD `agreement_signed_at` integer;
--> statement-breakpoint
ALTER TABLE `institutions` ADD `agreement_signed_by` text REFERENCES accounts(id) ON DELETE SET NULL;
--> statement-breakpoint
UPDATE `institutions` SET `agreement_signed_at` = `created_at` WHERE `advisor_view_enabled` = 1;
--> statement-breakpoint
ALTER TABLE `invites` ADD `role` text DEFAULT 'student' NOT NULL;
--> statement-breakpoint
ALTER TABLE `invites` ADD `is_primary` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `invites` ADD `email` text;
