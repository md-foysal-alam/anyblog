ALTER TABLE "creator_wallet_ledger" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "creator_wallets" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "paid_group_payments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "paid_group_playlists" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "paid_group_videos" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "creator_wallet_ledger" CASCADE;--> statement-breakpoint
DROP TABLE "creator_wallets" CASCADE;--> statement-breakpoint
DROP TABLE "paid_group_payments" CASCADE;--> statement-breakpoint
DROP TABLE "paid_group_playlists" CASCADE;--> statement-breakpoint
DROP TABLE "paid_group_videos" CASCADE;--> statement-breakpoint
ALTER TABLE "community_groups" DROP CONSTRAINT "community_groups_paid_price_chk";--> statement-breakpoint
ALTER TABLE "community_groups" DROP CONSTRAINT "community_groups_fee_bps_chk";--> statement-breakpoint
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_kind_chk";--> statement-breakpoint
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_linked_group_id_community_groups_id_fk";
--> statement-breakpoint
DROP INDEX "conversations_linked_group_unique";--> statement-breakpoint
ALTER TABLE "community_group_members" DROP COLUMN "phone_number";--> statement-breakpoint
ALTER TABLE "community_group_members" DROP COLUMN "paid_amount_bdt";--> statement-breakpoint
ALTER TABLE "community_groups" DROP COLUMN "is_dedicated_paid";--> statement-breakpoint
ALTER TABLE "community_groups" DROP COLUMN "current_price_bdt";--> statement-breakpoint
ALTER TABLE "community_groups" DROP COLUMN "tagline";--> statement-breakpoint
ALTER TABLE "community_groups" DROP COLUMN "platform_fee_bps";--> statement-breakpoint
ALTER TABLE "conversations" DROP COLUMN "kind";--> statement-breakpoint
ALTER TABLE "conversations" DROP COLUMN "linked_group_id";