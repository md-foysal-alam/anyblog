CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "accounts_username_trgm_idx" ON "accounts" USING gin ("username" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "accounts_display_name_trgm_idx" ON "accounts" USING gin ("display_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "community_groups_name_trgm_idx" ON "community_groups" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "community_groups_slug_trgm_idx" ON "community_groups" USING gin ("slug" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "community_groups_description_trgm_idx" ON "community_groups" USING gin ("description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "posts_title_trgm_idx" ON "posts" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "posts_content_trgm_idx" ON "posts" USING gin ("content" gin_trgm_ops);