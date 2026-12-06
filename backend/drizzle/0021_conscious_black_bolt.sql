CREATE TABLE "post_markdown" (
	"post_id" uuid PRIMARY KEY NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "post_markdown" ADD CONSTRAINT "post_markdown_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "post_markdown" ("post_id", "content", "created_at", "updated_at")
SELECT "id", "content", "created_at", "updated_at"
FROM "posts"
WHERE "content" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" DROP COLUMN "content";