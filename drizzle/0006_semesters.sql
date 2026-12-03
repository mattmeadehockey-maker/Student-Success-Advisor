CREATE TABLE `semesters` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`name` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `semesters_student_idx` ON `semesters` (`student_id`);--> statement-breakpoint
ALTER TABLE `courses` ADD `semester_id` text REFERENCES semesters(id);--> statement-breakpoint
ALTER TABLE `syllabus_docs` ADD `semester_id` text REFERENCES semesters(id);--> statement-breakpoint
-- Existing courses: one semester per distinct term label (the course's own term, or "Fall 2026"-style
-- from its start date when it has none), newest first.
INSERT INTO `semesters` (`id`, `student_id`, `name`, `position`)
WITH labeled AS (
	SELECT `student_id`, `term_start_date`,
		CASE WHEN trim(`term`) <> '' THEN trim(`term`) ELSE
			(CASE WHEN CAST(substr(`term_start_date`, 6, 2) AS INTEGER) BETWEEN 8 AND 12 THEN 'Fall'
				WHEN CAST(substr(`term_start_date`, 6, 2) AS INTEGER) BETWEEN 1 AND 5 THEN 'Spring'
				ELSE 'Summer' END) || ' ' || substr(`term_start_date`, 1, 4)
		END AS `label`
	FROM `courses`
), grouped AS (
	SELECT `student_id`, min(`label`) AS `label`, max(`term_start_date`) AS `latest`
	FROM labeled GROUP BY `student_id`, lower(`label`)
)
SELECT lower(hex(randomblob(16))), `student_id`, `label`,
	ROW_NUMBER() OVER (PARTITION BY `student_id` ORDER BY `latest` DESC, `label`) - 1
FROM grouped;--> statement-breakpoint
UPDATE `courses` SET `semester_id` = (
	SELECT s.`id` FROM `semesters` s
	WHERE s.`student_id` = `courses`.`student_id` AND lower(s.`name`) = lower(
		CASE WHEN trim(`courses`.`term`) <> '' THEN trim(`courses`.`term`) ELSE
			(CASE WHEN CAST(substr(`courses`.`term_start_date`, 6, 2) AS INTEGER) BETWEEN 8 AND 12 THEN 'Fall'
				WHEN CAST(substr(`courses`.`term_start_date`, 6, 2) AS INTEGER) BETWEEN 1 AND 5 THEN 'Spring'
				ELSE 'Summer' END) || ' ' || substr(`courses`.`term_start_date`, 1, 4)
		END)
);
