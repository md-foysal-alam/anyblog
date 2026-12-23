CREATE TABLE "community_group_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "community_group_members_role_chk" CHECK ("community_group_members"."role" in ('owner', 'admin', 'moderator', 'member')),
	CONSTRAINT "community_group_members_status_chk" CHECK ("community_group_members"."status" in ('active', 'pending', 'banned'))
);
--> statement-breakpoint
CREATE TABLE "community_group_post_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "community_group_post_reactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "community_group_posts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "community_groups" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"cover_url" text,
	"privacy" text DEFAULT 'public' NOT NULL,
	"owner_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "community_groups_slug_unique" UNIQUE("slug"),
	CONSTRAINT "community_groups_privacy_chk" CHECK ("community_groups"."privacy" in ('public', 'private'))
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "facebook_url" text;--> statement-breakpoint
ALTER TABLE "community_group_members" ADD CONSTRAINT "community_group_members_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_members" ADD CONSTRAINT "community_group_members_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_post_comments" ADD CONSTRAINT "community_group_post_comments_post_id_community_group_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_group_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_post_comments" ADD CONSTRAINT "community_group_post_comments_author_id_accounts_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_post_reactions" ADD CONSTRAINT "community_group_post_reactions_post_id_community_group_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."community_group_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_post_reactions" ADD CONSTRAINT "community_group_post_reactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD CONSTRAINT "community_group_posts_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD CONSTRAINT "community_group_posts_author_id_accounts_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_owner_id_accounts_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "community_group_members_group_account_unique" ON "community_group_members" USING btree ("group_id","account_id");--> statement-breakpoint
CREATE INDEX "community_group_members_group_idx" ON "community_group_members" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "community_group_members_account_idx" ON "community_group_members" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "community_group_members_status_idx" ON "community_group_members" USING btree ("group_id","status");--> statement-breakpoint
CREATE INDEX "community_group_post_comments_post_created_idx" ON "community_group_post_comments" USING btree ("post_id","created_at","id");--> statement-breakpoint
CREATE INDEX "community_group_post_comments_author_idx" ON "community_group_post_comments" USING btree ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "community_group_post_reactions_post_account_unique" ON "community_group_post_reactions" USING btree ("post_id","account_id");--> statement-breakpoint
CREATE INDEX "community_group_post_reactions_post_idx" ON "community_group_post_reactions" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "community_group_post_reactions_account_idx" ON "community_group_post_reactions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "community_group_posts_group_created_idx" ON "community_group_posts" USING btree ("group_id","created_at","id");--> statement-breakpoint
CREATE INDEX "community_group_posts_author_idx" ON "community_group_posts" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "community_groups_owner_idx" ON "community_groups" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "community_groups_privacy_idx" ON "community_groups" USING btree ("privacy");--> statement-breakpoint
CREATE INDEX "community_groups_created_idx" ON "community_groups" USING btree ("created_at");