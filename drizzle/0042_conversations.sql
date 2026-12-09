CREATE TABLE `chat_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`title` text NOT NULL,
	`course_id` text,
	`pinned_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`last_message_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `chat_conversations_student_idx` ON `chat_conversations` (`student_id`,`last_message_at`);
--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `conversation_id` text REFERENCES `chat_conversations`(`id`) ON DELETE cascade;
--> statement-breakpoint
CREATE INDEX `chat_messages_conversation_idx` ON `chat_messages` (`conversation_id`,`created_at`);
--> statement-breakpoint
INSERT INTO `chat_conversations` (`id`, `student_id`, `title`, `created_at`, `last_message_at`)
SELECT
	lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' ||
		substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
	`student_id`, 'Earlier chat', min(`created_at`), max(`created_at`)
FROM `chat_messages`
GROUP BY `student_id`;
--> statement-breakpoint
UPDATE `chat_messages` SET `conversation_id` = (
	SELECT c.`id` FROM `chat_conversations` c WHERE c.`student_id` = `chat_messages`.`student_id`
) WHERE `conversation_id` IS NULL;
