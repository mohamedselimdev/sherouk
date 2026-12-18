CREATE TABLE `inventory_sync_events` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`event_id` text NOT NULL,
	`branch_code` text NOT NULL,
	`sku` text NOT NULL,
	`quantity` integer NOT NULL,
	`status` text NOT NULL,
	`reason` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inventory_sync_event_uq` ON `inventory_sync_events` (`source`,`event_id`);--> statement-breakpoint
CREATE INDEX `inventory_sync_status_idx` ON `inventory_sync_events` (`status`,`created_at`);--> statement-breakpoint
ALTER TABLE `branches` ADD `external_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `branches_external_code_unique` ON `branches` (`external_code`);