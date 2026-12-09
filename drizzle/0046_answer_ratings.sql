ALTER TABLE `chat_messages` ADD `rating` text;
--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `rating_reason` text;
--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `rated_at` integer;
--> statement-breakpoint
CREATE INDEX `chat_messages_rating_idx` ON `chat_messages` (`rated_at`);
