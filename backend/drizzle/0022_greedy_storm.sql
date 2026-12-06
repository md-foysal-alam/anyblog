ALTER TABLE "posts" ADD COLUMN "content" text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE "posts" AS post
SET "content" = markdown."content"
FROM "post_markdown" AS markdown
WHERE markdown."post_id" = post."id";--> statement-breakpoint
ALTER TABLE "posts" ALTER COLUMN "content" DROP DEFAULT;--> statement-breakpoint
DROP TABLE "post_markdown" CASCADE;