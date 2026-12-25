CREATE TABLE "creator_wallet_ledger" (
	"id" uuid PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"payment_id" uuid,
	"kind" text NOT NULL,
	"amount_bdt" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "creator_wallets" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"pending_balance_bdt" integer DEFAULT 0 NOT NULL,
	"available_balance_bdt" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "creator_wallets_nonnegative_chk" CHECK ("creator_wallets"."pending_balance_bdt" >= 0 and "creator_wallets"."available_balance_bdt" >= 0)
);
--> statement-breakpoint
CREATE TABLE "paid_group_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"phone_number" text NOT NULL,
	"provider" text DEFAULT 'bkash' NOT NULL,
	"expected_amount_bdt" integer NOT NULL,
	"platform_fee_bps" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"trx_id" text,
	"raw_payload" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "paid_group_payments_trx_id_unique" UNIQUE("trx_id"),
	CONSTRAINT "paid_group_payments_amount_chk" CHECK ("paid_group_payments"."expected_amount_bdt" > 0),
	CONSTRAINT "paid_group_payments_status_chk" CHECK ("paid_group_payments"."status" in ('pending', 'completed', 'failed', 'refunded'))
);
--> statement-breakpoint
CREATE TABLE "paid_group_playlists" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"title" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "paid_group_videos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"group_id" uuid NOT NULL,
	"playlist_id" uuid NOT NULL,
	"title" text NOT NULL,
	"storage_key" text NOT NULL,
	"is_preview" boolean DEFAULT false NOT NULL,
	"duration_seconds" integer,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "paid_group_videos_duration_chk" CHECK ("paid_group_videos"."duration_seconds" is null or "paid_group_videos"."duration_seconds" >= 0)
);
--> statement-breakpoint
ALTER TABLE "community_group_members" DROP CONSTRAINT "community_group_members_status_chk";--> statement-breakpoint
ALTER TABLE "community_group_members" ADD COLUMN "phone_number" text;--> statement-breakpoint
ALTER TABLE "community_group_members" ADD COLUMN "paid_amount_bdt" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "is_dedicated_paid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "current_price_bdt" integer;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "tagline" text;--> statement-breakpoint
ALTER TABLE "community_groups" ADD COLUMN "platform_fee_bps" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "kind" text DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "conversations" ADD COLUMN "linked_group_id" uuid;--> statement-breakpoint
ALTER TABLE "creator_wallet_ledger" ADD CONSTRAINT "creator_wallet_ledger_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_wallet_ledger" ADD CONSTRAINT "creator_wallet_ledger_payment_id_paid_group_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."paid_group_payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creator_wallets" ADD CONSTRAINT "creator_wallets_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paid_group_payments" ADD CONSTRAINT "paid_group_payments_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paid_group_payments" ADD CONSTRAINT "paid_group_payments_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paid_group_playlists" ADD CONSTRAINT "paid_group_playlists_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paid_group_videos" ADD CONSTRAINT "paid_group_videos_group_id_community_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "paid_group_videos" ADD CONSTRAINT "paid_group_videos_playlist_id_paid_group_playlists_id_fk" FOREIGN KEY ("playlist_id") REFERENCES "public"."paid_group_playlists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "creator_wallet_ledger_account_created_idx" ON "creator_wallet_ledger" USING btree ("account_id","created_at");--> statement-breakpoint
CREATE INDEX "paid_group_payments_group_account_idx" ON "paid_group_payments" USING btree ("group_id","account_id");--> statement-breakpoint
CREATE INDEX "paid_group_playlists_group_order_idx" ON "paid_group_playlists" USING btree ("group_id","sort_order");--> statement-breakpoint
CREATE INDEX "paid_group_videos_playlist_order_idx" ON "paid_group_videos" USING btree ("playlist_id","sort_order");--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_linked_group_id_community_groups_id_fk" FOREIGN KEY ("linked_group_id") REFERENCES "public"."community_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_linked_group_unique" ON "conversations" USING btree ("linked_group_id");--> statement-breakpoint
ALTER TABLE "community_group_members" ADD CONSTRAINT "community_group_members_status_chk" CHECK ("community_group_members"."status" in ('active', 'pending', 'banned', 'revoked'));--> statement-breakpoint
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_paid_price_chk" CHECK (not "community_groups"."is_dedicated_paid" or "community_groups"."current_price_bdt" > 0);--> statement-breakpoint
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_fee_bps_chk" CHECK ("community_groups"."platform_fee_bps" between 0 and 10000);--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_kind_chk" CHECK ("conversations"."kind" in ('normal', 'paid_group'));