ALTER TABLE `library_docs` ADD `institution_id` text REFERENCES institutions(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `knowledge_chunks` ADD `institution_id` text REFERENCES institutions(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `school_dates` ADD `institution_id` text REFERENCES institutions(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `shared_syllabi` ADD `institution_id` text REFERENCES institutions(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE `school_settings` ADD `institution_id` text REFERENCES institutions(id) ON DELETE SET NULL;
--> statement-breakpoint
UPDATE `library_docs` SET `institution_id` = (SELECT i.id FROM institutions i WHERE lower(i.name) = lower(trim(library_docs.school)) OR lower(i.name) LIKE lower(trim(library_docs.school)) || ' %' ORDER BY i.created_at LIMIT 1) WHERE `school` IS NOT NULL AND trim(`school`) <> '';
--> statement-breakpoint
UPDATE `knowledge_chunks` SET `institution_id` = (SELECT i.id FROM institutions i WHERE lower(i.name) = lower(trim(knowledge_chunks.school)) OR lower(i.name) LIKE lower(trim(knowledge_chunks.school)) || ' %' ORDER BY i.created_at LIMIT 1) WHERE `student_id` IS NULL AND `school` IS NOT NULL AND trim(`school`) <> '';
--> statement-breakpoint
UPDATE `school_dates` SET `institution_id` = (SELECT i.id FROM institutions i WHERE lower(i.name) = lower(trim(school_dates.school)) OR lower(i.name) LIKE lower(trim(school_dates.school)) || ' %' ORDER BY i.created_at LIMIT 1) WHERE `school` IS NOT NULL AND trim(`school`) <> '';
--> statement-breakpoint
UPDATE `shared_syllabi` SET `institution_id` = (SELECT i.id FROM institutions i WHERE lower(i.name) = lower(trim(shared_syllabi.school)) OR lower(i.name) LIKE lower(trim(shared_syllabi.school)) || ' %' ORDER BY i.created_at LIMIT 1) WHERE trim(`school`) <> '';
--> statement-breakpoint
UPDATE `school_settings` SET `institution_id` = (SELECT i.id FROM institutions i WHERE lower(i.name) = lower(trim(school_settings.school)) OR lower(i.name) LIKE lower(trim(school_settings.school)) || ' %' ORDER BY i.created_at LIMIT 1) WHERE trim(`school`) <> '';
--> statement-breakpoint
CREATE INDEX `library_docs_institution_idx` ON `library_docs` (`institution_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `school_settings_institution_unique` ON `school_settings` (`institution_id`) WHERE `institution_id` IS NOT NULL;
--> statement-breakpoint
UPDATE `invites` SET `expires_at` = unixepoch() * 1000 WHERE `invited_by_student_id` IS NOT NULL AND `used_at` IS NULL AND `institution_id` IS NULL AND `expires_at` > unixepoch() * 1000;
