CREATE TABLE `knowledge_chunks` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text,
	`kind` text NOT NULL,
	`source_id` text NOT NULL,
	`course_id` text,
	`title` text NOT NULL,
	`text` text NOT NULL,
	`href` text,
	`content_hash` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `knowledge_student_source_idx` ON `knowledge_chunks` (`student_id`,`kind`,`source_id`);
--> statement-breakpoint
CREATE VIRTUAL TABLE `knowledge_fts` USING fts5(title, text, content='knowledge_chunks', content_rowid='rowid', tokenize='porter unicode61');
--> statement-breakpoint
CREATE TRIGGER `knowledge_ai` AFTER INSERT ON `knowledge_chunks` BEGIN
	INSERT INTO knowledge_fts(rowid, title, text) VALUES (new.rowid, new.title, new.text);
END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_ad` AFTER DELETE ON `knowledge_chunks` BEGIN
	INSERT INTO knowledge_fts(knowledge_fts, rowid, title, text) VALUES ('delete', old.rowid, old.title, old.text);
END;
--> statement-breakpoint
CREATE TRIGGER `knowledge_au` AFTER UPDATE ON `knowledge_chunks` BEGIN
	INSERT INTO knowledge_fts(knowledge_fts, rowid, title, text) VALUES ('delete', old.rowid, old.title, old.text);
	INSERT INTO knowledge_fts(rowid, title, text) VALUES (new.rowid, new.title, new.text);
END;
--> statement-breakpoint
ALTER TABLE `students` ADD `advisor_uses_journal` integer DEFAULT 1 NOT NULL;
