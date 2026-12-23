CREATE TABLE "community_group_post_media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"type" text NOT NULL,
	"url" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "community_group_post_media_type_chk" CHECK ("community_group_post_media"."type" in ('image', 'video'))
);
--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "theme" text DEFAULT 'default' NOT NULL;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "tagged_user_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
ALTER TABLE "community_group_post_media" ADD CONSTRAINT "community_group_post_media_post_id_community_group_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_group_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_group_post_media_post_idx" ON "community_group_post_media" USING btree ("post_id","position");--> statement-breakpoint
CREATE INDEX "community_group_posts_tags_idx" ON "community_group_posts" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "community_group_posts_tagged_users_idx" ON "community_group_posts" USING gin ("tagged_user_ids");