CREATE TABLE `shared_items` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`source_id` text,
	`shared_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`withdrawn_at` integer,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `shared_items_student_idx` ON `shared_items` (`student_id`, `shared_at`);
--> statement-breakpoint
CREATE TABLE `student_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`institution_id` text NOT NULL,
	`name` text NOT NULL,
	`liaison_account_id` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`liaison_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `student_groups_name_idx` ON `student_groups` (`institution_id`, lower(`name`));
--> statement-breakpoint
CREATE TABLE `student_group_members` (
	`group_id` text NOT NULL,
	`student_id` text NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`added_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	PRIMARY KEY(`group_id`, `student_id`),
	FOREIGN KEY (`group_id`) REFERENCES `student_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TRIGGER `student_group_members_same_institution` BEFORE INSERT ON `student_group_members`
WHEN (SELECT institution_id FROM students WHERE id = NEW.student_id) IS NOT (SELECT institution_id FROM student_groups WHERE id = NEW.group_id)
BEGIN SELECT RAISE(ABORT, 'A group member must be a student of the same institution.'); END;
--> statement-breakpoint
CREATE TRIGGER `student_group_members_student_leaves` AFTER UPDATE OF `institution_id` ON `students`
WHEN OLD.institution_id IS NOT NEW.institution_id
BEGIN DELETE FROM student_group_members WHERE student_id = OLD.id; END;
--> statement-breakpoint
CREATE TABLE `announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`institution_id` text NOT NULL,
	`author_account_id` text,
	`audience` text NOT NULL,
	`group_id` text,
	`student_id` text,
	`title` text,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`retracted_at` integer,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `announcement_recipients` (
	`announcement_id` text NOT NULL,
	`student_id` text NOT NULL,
	`read_at` integer,
	`emailed_at` integer,
	PRIMARY KEY(`announcement_id`, `student_id`),
	FOREIGN KEY (`announcement_id`) REFERENCES `announcements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `announcement_recipients_student_idx` ON `announcement_recipients` (`student_id`);
