CREATE TYPE "public"."reel_visibility" AS ENUM('public', 'followers', 'private');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'reel_reaction' BEFORE 'group_invite';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'reel_comment' BEFORE 'group_invite';--> statement-breakpoint
CREATE TABLE "reel_comment_reactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"comment_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reel_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"reel_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"parent_id" uuid,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reel_reactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"reel_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reel_saves" (
	"id" uuid PRIMARY KEY NOT NULL,
	"reel_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reels" (
	"id" uuid PRIMARY KEY NOT NULL,
	"author_id" uuid NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	"video_url" text NOT NULL,
	"thumbnail_url" text,
	"audio_name" text,
	"visibility" "reel_visibility" DEFAULT 'public' NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"share_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "reel_id" uuid;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "reel_comment_id" uuid;--> statement-breakpoint
ALTER TABLE "reel_comment_reactions" ADD CONSTRAINT "reel_comment_reactions_comment_id_reel_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."reel_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_comment_reactions" ADD CONSTRAINT "reel_comment_reactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_comments" ADD CONSTRAINT "reel_comments_reel_id_reels_id_fk" FOREIGN KEY ("reel_id") REFERENCES "public"."reels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_comments" ADD CONSTRAINT "reel_comments_author_id_accounts_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_comments" ADD CONSTRAINT "reel_comments_parent_id_reel_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."reel_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_reactions" ADD CONSTRAINT "reel_reactions_reel_id_reels_id_fk" FOREIGN KEY ("reel_id") REFERENCES "public"."reels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_reactions" ADD CONSTRAINT "reel_reactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_saves" ADD CONSTRAINT "reel_saves_reel_id_reels_id_fk" FOREIGN KEY ("reel_id") REFERENCES "public"."reels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reel_saves" ADD CONSTRAINT "reel_saves_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reels" ADD CONSTRAINT "reels_author_id_accounts_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reel_comment_reactions_comment_account_unique" ON "reel_comment_reactions" USING btree ("comment_id","account_id");--> statement-breakpoint
CREATE INDEX "reel_comment_reactions_comment_idx" ON "reel_comment_reactions" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "reel_comment_reactions_account_idx" ON "reel_comment_reactions" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "reel_comments_reel_created_idx" ON "reel_comments" USING btree ("reel_id","created_at","id");--> statement-breakpoint
CREATE INDEX "reel_comments_author_idx" ON "reel_comments" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "reel_comments_parent_idx" ON "reel_comments" USING btree ("parent_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reel_reactions_reel_account_unique" ON "reel_reactions" USING btree ("reel_id","account_id");--> statement-breakpoint
CREATE INDEX "reel_reactions_reel_idx" ON "reel_reactions" USING btree ("reel_id");--> statement-breakpoint
CREATE INDEX "reel_reactions_account_idx" ON "reel_reactions" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reel_saves_reel_account_unique" ON "reel_saves" USING btree ("reel_id","account_id");--> statement-breakpoint
CREATE INDEX "reel_saves_reel_idx" ON "reel_saves" USING btree ("reel_id");--> statement-breakpoint
CREATE INDEX "reel_saves_account_idx" ON "reel_saves" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "reels_author_created_idx" ON "reels" USING btree ("author_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "reels_created_idx" ON "reels" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "reels_visibility_idx" ON "reels" USING btree ("visibility");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_reel_id_reels_id_fk" FOREIGN KEY ("reel_id") REFERENCES "public"."reels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_reel_comment_id_reel_comments_id_fk" FOREIGN KEY ("reel_comment_id") REFERENCES "public"."reel_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_reel_reaction_unique" ON "notifications" USING btree ("recipient_id","actor_id","reel_id") WHERE "notifications"."reel_comment_id" is null;