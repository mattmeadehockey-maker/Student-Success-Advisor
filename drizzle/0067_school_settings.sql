CREATE TABLE `school_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`school` text NOT NULL,
	`booking_url` text,
	`booking_label` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `school_settings_school_unique` ON `school_settings` (`school`);
--> statement-breakpoint
INSERT INTO `school_settings` (`id`, `school`, `booking_url`, `booking_label`) VALUES ('babson-college', 'Babson College', 'https://advising.babson.edu', 'Advisor Link');
