DROP TABLE IF EXISTS paid_group_videos CASCADE;
DROP TABLE IF EXISTS paid_group_playlists CASCADE;
DROP TABLE IF EXISTS creator_wallet_ledger CASCADE;
DROP TABLE IF EXISTS paid_group_payments CASCADE;
DROP TABLE IF EXISTS creator_wallets CASCADE;

-- Retain existing communities as regular private groups when the paid-group
-- feature is removed. Only paid-only room metadata and content are discarded.
UPDATE conversations
SET kind = 'normal', linked_group_id = NULL
WHERE kind = 'paid_group';
UPDATE community_groups
SET is_dedicated_paid = false, current_price_bdt = NULL, platform_fee_bps = 1000
WHERE is_dedicated_paid = true;

ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_kind_chk;
DROP INDEX IF EXISTS conversations_linked_group_unique;
ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_linked_group_id_community_groups_id_fk;
ALTER TABLE conversations DROP COLUMN IF EXISTS linked_group_id;
ALTER TABLE conversations DROP COLUMN IF EXISTS kind;
ALTER TABLE community_groups DROP CONSTRAINT IF EXISTS community_groups_paid_price_chk;
ALTER TABLE community_groups DROP CONSTRAINT IF EXISTS community_groups_fee_bps_chk;
ALTER TABLE community_groups DROP COLUMN IF EXISTS is_dedicated_paid;
ALTER TABLE community_groups DROP COLUMN IF EXISTS current_price_bdt;
ALTER TABLE community_groups DROP COLUMN IF EXISTS tagline;
ALTER TABLE community_groups DROP COLUMN IF EXISTS platform_fee_bps;
ALTER TABLE community_group_members DROP COLUMN IF EXISTS phone_number;
ALTER TABLE community_group_members DROP COLUMN IF EXISTS paid_amount_bdt;
