CREATE TABLE "discuss_message_reactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"message_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"emoji" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "discuss_messages" ADD COLUMN "reply_to_id" uuid;--> statement-breakpoint
ALTER TABLE "discuss_messages" ADD COLUMN "edited_at" timestamp;--> statement-breakpoint
ALTER TABLE "discuss_messages" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "discuss_message_reactions" ADD CONSTRAINT "discuss_message_reactions_message_id_discuss_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."discuss_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discuss_message_reactions" ADD CONSTRAINT "discuss_message_reactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "discuss_message_reactions_message_account_unique" ON "discuss_message_reactions" USING btree ("message_id","account_id");--> statement-breakpoint
CREATE INDEX "discuss_message_reactions_message_idx" ON "discuss_message_reactions" USING btree ("message_id");--> statement-breakpoint
ALTER TABLE "discuss_messages" ADD CONSTRAINT "discuss_messages_reply_to_id_discuss_messages_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."discuss_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discuss_messages_reply_idx" ON "discuss_messages" USING btree ("reply_to_id");