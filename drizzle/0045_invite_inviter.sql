ALTER TABLE `invites` ADD `invited_by_student_id` text REFERENCES students(id) ON DELETE set null;
--> statement-breakpoint
CREATE INDEX `invites_inviter_idx` ON `invites` (`invited_by_student_id`);
