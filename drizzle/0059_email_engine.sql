CREATE TABLE `email_kind_settings` (
	`kind` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`min_gap_hours` integer,
	`max_per_window` integer,
	`window_days` integer,
	`subject_override` text,
	`intro_override` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_preferences` (
	`student_id` text PRIMARY KEY NOT NULL,
	`cadence` text DEFAULT 'normal' NOT NULL,
	`cadence_source` text DEFAULT 'default' NOT NULL,
	`kinds_off` text DEFAULT '[]' NOT NULL,
	`recap_day` integer,
	`recap_hour` integer,
	`paused_until` integer,
	`unsubscribed_at` integer,
	`token` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_preferences_token_unique` ON `email_preferences` (`token`);--> statement-breakpoint
CREATE TABLE `email_sends` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`kind` text NOT NULL,
	`dedupe_key` text NOT NULL,
	`status` text NOT NULL,
	`skip_reason` text,
	`subject` text,
	`facts` text,
	`campaign_id` text,
	`resend_id` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`sent_at` integer,
	`clicked_at` integer,
	`returned_at` integer,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_sends_dedupe_unique` ON `email_sends` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `email_sends_student_idx` ON `email_sends` (`student_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `email_sends_kind_idx` ON `email_sends` (`kind`,`created_at`);--> statement-breakpoint
CREATE TABLE `email_suppressions` (
	`email` text PRIMARY KEY NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);

--> statement-breakpoint
-- Everyone who already has an account starts on the lighter cadence. The weekly recap stays opt-in for them: it is
-- only on for students whose weekly digest was already turned on (their unsubscribe token carries over).
INSERT INTO `email_preferences` (`student_id`, `cadence`, `cadence_source`, `kinds_off`, `token`)
SELECT s.`id`, 'light', 'default',
  CASE WHEN COALESCE(d.`enabled`, 0) = 1 THEN '[]' ELSE '["weekly_recap"]' END,
  COALESCE(d.`token`, lower(hex(randomblob(24))))
FROM `students` s LEFT JOIN `digest_settings` d ON d.`student_id` = s.`id`;
