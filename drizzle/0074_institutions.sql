ALTER TABLE `schools` RENAME TO `institutions`;
--> statement-breakpoint
DROP INDEX `schools_name_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `institutions_name_unique` ON `institutions` (lower("name"));
--> statement-breakpoint
ALTER TABLE `students` RENAME COLUMN `school_id` TO `institution_id`;
--> statement-breakpoint
ALTER TABLE `invites` RENAME COLUMN `school_id` TO `institution_id`;
--> statement-breakpoint
ALTER TABLE `school_advisors` RENAME COLUMN `school_id` TO `institution_id`;
--> statement-breakpoint
ALTER TABLE `school_connections` RENAME TO `institution_connections`;
--> statement-breakpoint
ALTER TABLE `institution_connections` RENAME COLUMN `school_id` TO `institution_id`;
--> statement-breakpoint
DROP INDEX `school_connections_kind_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `institution_connections_kind_unique` ON `institution_connections` (`institution_id`,`kind`);
--> statement-breakpoint
ALTER TABLE `sso_identities` RENAME COLUMN `school_id` TO `institution_id`;
--> statement-breakpoint
DROP INDEX `sso_identities_school_subject_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `sso_identities_institution_subject_unique` ON `sso_identities` (`institution_id`,`subject`);
--> statement-breakpoint
ALTER TABLE `school_setup_links` RENAME TO `institution_setup_links`;
--> statement-breakpoint
ALTER TABLE `institution_setup_links` RENAME COLUMN `school_id` TO `institution_id`;
--> statement-breakpoint
DROP INDEX `school_setup_links_token_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `institution_setup_links_token_unique` ON `institution_setup_links` (`token_hash`);
