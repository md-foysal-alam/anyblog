CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"participant_one_id" uuid NOT NULL,
	"participant_two_id" uuid NOT NULL,
	"last_message_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "conversations_no_self_chk" CHECK ("conversations"."participant_one_id" <> "conversations"."participant_two_id")
);
--> statement-breakpoint
CREATE TABLE "discuss_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"content" text NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_participant_one_id_accounts_id_fk" FOREIGN KEY ("participant_one_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_participant_two_id_accounts_id_fk" FOREIGN KEY ("participant_two_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discuss_messages" ADD CONSTRAINT "discuss_messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discuss_messages" ADD CONSTRAINT "discuss_messages_sender_id_accounts_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_pair_unique" ON "conversations" USING btree ("participant_one_id","participant_two_id");--> statement-breakpoint
CREATE INDEX "conversations_participant_one_idx" ON "conversations" USING btree ("participant_one_id");--> statement-breakpoint
CREATE INDEX "conversations_participant_two_idx" ON "conversations" USING btree ("participant_two_id");--> statement-breakpoint
CREATE INDEX "conversations_last_message_idx" ON "conversations" USING btree ("last_message_at");--> statement-breakpoint
CREATE INDEX "discuss_messages_conversation_created_idx" ON "discuss_messages" USING btree ("conversation_id","created_at","id");--> statement-breakpoint
CREATE INDEX "discuss_messages_sender_idx" ON "discuss_messages" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "discuss_messages_unread_idx" ON "discuss_messages" USING btree ("conversation_id","sender_id") WHERE "discuss_messages"."read_at" is null;