ALTER TABLE "user_edges" ADD COLUMN "watch_progress" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_edges" ADD COLUMN "watch_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_edges" ADD COLUMN "last_watched_at" timestamp;--> statement-breakpoint
ALTER TABLE "user_edges" ADD COLUMN "skipped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "onboarded_at" timestamp;