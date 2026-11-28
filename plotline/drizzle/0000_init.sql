CREATE TABLE "ask_comments" (
	"id" serial PRIMARY KEY NOT NULL,
	"ask_id" integer NOT NULL,
	"author_uid" text NOT NULL,
	"author_name" text NOT NULL,
	"author_initials" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ask_suggestions" (
	"id" serial PRIMARY KEY NOT NULL,
	"ask_id" integer NOT NULL,
	"item_id" text NOT NULL,
	"suggested_by" text NOT NULL,
	"suggested_by_uid" text,
	"is_muse" boolean DEFAULT false NOT NULL,
	"muse_reason" text,
	"upvotes" integer DEFAULT 1 NOT NULL,
	"comment_text" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "community_asks" (
	"id" serial PRIMARY KEY NOT NULL,
	"client_ask_id" text NOT NULL,
	"author_uid" text NOT NULL,
	"author_name" text NOT NULL,
	"author_handle" text NOT NULL,
	"author_initials" text NOT NULL,
	"question" text NOT NULL,
	"media_focus" text DEFAULT 'All' NOT NULL,
	"genre_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"mood_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"votes" integer DEFAULT 1 NOT NULL,
	"views" integer DEFAULT 1 NOT NULL,
	"card_gradient" text DEFAULT 'from-[#FF5A5F] via-[#F97316] to-[#B45309]' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "community_asks_client_ask_id_unique" UNIQUE("client_ask_id")
);
--> statement-breakpoint
CREATE TABLE "custom_lists" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"item_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "suggestion_votes" (
	"id" serial PRIMARY KEY NOT NULL,
	"suggestion_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_edges" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"item_id" text NOT NULL,
	"status" text DEFAULT 'None' NOT NULL,
	"is_liked" boolean DEFAULT false NOT NULL,
	"rating" integer,
	"review" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text DEFAULT 'Plotline Explorer' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "ask_comments" ADD CONSTRAINT "ask_comments_ask_id_community_asks_id_fk" FOREIGN KEY ("ask_id") REFERENCES "public"."community_asks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ask_suggestions" ADD CONSTRAINT "ask_suggestions_ask_id_community_asks_id_fk" FOREIGN KEY ("ask_id") REFERENCES "public"."community_asks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_lists" ADD CONSTRAINT "custom_lists_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestion_votes" ADD CONSTRAINT "suggestion_votes_suggestion_id_ask_suggestions_id_fk" FOREIGN KEY ("suggestion_id") REFERENCES "public"."ask_suggestions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestion_votes" ADD CONSTRAINT "suggestion_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_edges" ADD CONSTRAINT "user_edges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "suggestion_votes_suggestion_user_idx" ON "suggestion_votes" USING btree ("suggestion_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_edges_user_item_idx" ON "user_edges" USING btree ("user_id","item_id");