CREATE TABLE `advisor_assignments` (
	`student_id` text PRIMARY KEY NOT NULL,
	`advisor_account_id` text NOT NULL,
	`institution_id` text NOT NULL,
	`term` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`assigned_by_account_id` text,
	`assigned_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`advisor_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assigned_by_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `advisor_assignments_advisor_idx` ON `advisor_assignments` (`advisor_account_id`);
--> statement-breakpoint
CREATE TABLE `advisor_assignment_history` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`advisor_account_id` text NOT NULL,
	`institution_id` text NOT NULL,
	`term` text,
	`source` text NOT NULL,
	`assigned_at` integer NOT NULL,
	`ended_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`ended_reason` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `advisor_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`author_account_id` text,
	`institution_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `advisor_notes_student_idx` ON `advisor_notes` (`student_id`, `created_at`);
--> statement-breakpoint
CREATE TRIGGER `advisor_assignments_rules_insert` BEFORE INSERT ON `advisor_assignments`
WHEN (SELECT institution_id FROM students WHERE id = NEW.student_id) IS NOT NEW.institution_id
  OR NOT EXISTS (SELECT 1 FROM institution_staff WHERE account_id = NEW.advisor_account_id AND institution_id = NEW.institution_id AND status = 'active' AND advises = 1)
BEGIN SELECT RAISE(ABORT, 'A student can only be assigned an active advisor of the same institution.'); END;
--> statement-breakpoint
CREATE TRIGGER `advisor_assignments_rules_update` BEFORE UPDATE ON `advisor_assignments`
WHEN (SELECT institution_id FROM students WHERE id = NEW.student_id) IS NOT NEW.institution_id
  OR NOT EXISTS (SELECT 1 FROM institution_staff WHERE account_id = NEW.advisor_account_id AND institution_id = NEW.institution_id AND status = 'active' AND advises = 1)
BEGIN SELECT RAISE(ABORT, 'A student can only be assigned an active advisor of the same institution.'); END;
--> statement-breakpoint
CREATE TRIGGER `advisor_assignments_student_leaves` AFTER UPDATE OF `institution_id` ON `students`
WHEN OLD.institution_id IS NOT NEW.institution_id
BEGIN
  INSERT INTO advisor_assignment_history (id, student_id, advisor_account_id, institution_id, term, source, assigned_at, ended_reason)
    SELECT lower(hex(randomblob(16))), student_id, advisor_account_id, institution_id, term, source, assigned_at, 'left'
    FROM advisor_assignments WHERE student_id = OLD.id;
  DELETE FROM advisor_assignments WHERE student_id = OLD.id;
END;
