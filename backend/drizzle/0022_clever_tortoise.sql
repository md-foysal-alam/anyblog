ALTER TABLE "accounts" ADD COLUMN "current_city" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "hometown" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "workplace" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "education" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "relationship_status" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "birthday" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "gender" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "languages" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "interests" text;
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "show_personal_details_on_profile" boolean DEFAULT false NOT NULL;
