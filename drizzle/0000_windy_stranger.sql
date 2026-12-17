CREATE TABLE `workspaces` (
	`sid` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`expires` integer NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_expiry` ON `workspaces` (`expires`);