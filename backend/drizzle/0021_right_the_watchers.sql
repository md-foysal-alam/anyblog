ALTER TABLE "accounts" ADD COLUMN "cover_url" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "phone_number" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "show_phone_on_profile" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "cover_url" text;