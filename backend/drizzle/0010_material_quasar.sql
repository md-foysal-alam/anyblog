CREATE TABLE "community_group_comment_reactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"comment_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "community_group_post_comments" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "video_url" text;--> statement-breakpoint
ALTER TABLE "community_group_comment_reactions" ADD CONSTRAINT "community_group_comment_reactions_comment_id_community_group_post_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."community_group_post_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_comment_reactions" ADD CONSTRAINT "community_group_comment_reactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "community_group_comment_reactions_comment_account_unique" ON "community_group_comment_reactions" USING btree ("comment_id","account_id");--> statement-breakpoint
CREATE INDEX "community_group_comment_reactions_comment_idx" ON "community_group_comment_reactions" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "community_group_comment_reactions_account_idx" ON "community_group_comment_reactions" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "community_group_post_comments" ADD CONSTRAINT "community_group_post_comments_parent_id_community_group_post_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."community_group_post_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_group_post_comments_parent_idx" ON "community_group_post_comments" USING btree ("post_id","parent_id");