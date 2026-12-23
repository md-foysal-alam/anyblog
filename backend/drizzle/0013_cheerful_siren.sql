CREATE TABLE "community_group_post_votes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"direction" "post_vote_direction" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "community_group_post_votes" ADD CONSTRAINT "community_group_post_votes_post_id_community_group_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_group_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_post_votes" ADD CONSTRAINT "community_group_post_votes_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "community_group_post_votes_post_account_unique" ON "community_group_post_votes" USING btree ("post_id","account_id");--> statement-breakpoint
CREATE INDEX "community_group_post_votes_post_idx" ON "community_group_post_votes" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "community_group_post_votes_account_idx" ON "community_group_post_votes" USING btree ("account_id");