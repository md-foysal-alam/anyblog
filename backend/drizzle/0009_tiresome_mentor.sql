ALTER TYPE "public"."notification_type" ADD VALUE 'group_invite';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'group_join_request';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'group_request_approved';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'group_post_pending';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'group_post_approved';--> statement-breakpoint
CREATE TABLE "community_group_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"inviter_id" uuid NOT NULL,
	"invitee_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "community_group_invites_status_chk" CHECK ("community_group_invites"."status" in ('pending', 'accepted', 'declined'))
);
--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "status" text DEFAULT 'published' NOT NULL;--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD COLUMN "is_pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "category" text DEFAULT 'general' NOT NULL;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "rules" text;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "require_post_approval" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "allow_member_posts" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_inviter_id_accounts_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "community_group_invites" ADD CONSTRAINT "community_group_invites_invitee_id_accounts_id_fk" FOREIGN KEY ("invitee_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "community_group_invites_group_invitee_unique" ON "community_group_invites" USING btree ("group_id","invitee_id");--> statement-breakpoint
CREATE INDEX "community_group_invites_invitee_status_idx" ON "community_group_invites" USING btree ("invitee_id","status");--> statement-breakpoint
CREATE INDEX "community_group_invites_inviter_idx" ON "community_group_invites" USING btree ("inviter_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_group_posts_group_status_idx" ON "community_group_posts" USING btree ("group_id","status");--> statement-breakpoint
CREATE INDEX "community_groups_category_idx" ON "community_groups" USING btree ("category");--> statement-breakpoint
ALTER TABLE "community_group_posts" ADD CONSTRAINT "community_group_posts_status_chk" CHECK ("community_group_posts"."status" in ('published', 'pending'));