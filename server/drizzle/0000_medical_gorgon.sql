CREATE TABLE "balls" (
	"match_id" text NOT NULL,
	"seq" integer NOT NULL,
	"innings" integer NOT NULL,
	"over" integer NOT NULL,
	"legal_ball" integer NOT NULL,
	"batter" text NOT NULL,
	"non_striker" text NOT NULL,
	"bowler" text NOT NULL,
	"runs" integer NOT NULL,
	"bat_runs" integer NOT NULL,
	"extras" integer NOT NULL,
	"extra_type" text,
	"is_legal" boolean NOT NULL,
	"wicket" jsonb,
	"score_runs" integer NOT NULL,
	"score_wickets" integer NOT NULL,
	"score_legal_balls" integer NOT NULL,
	"target" integer,
	"commentary" text NOT NULL,
	"commentary_source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "balls_match_id_seq_pk" PRIMARY KEY("match_id","seq"),
	CONSTRAINT "balls_runs_add_up" CHECK ("balls"."runs" = "balls"."bat_runs" + "balls"."extras")
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"user_id" integer NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "innings_summaries" (
	"match_id" text NOT NULL,
	"innings" integer NOT NULL,
	"summary" text NOT NULL,
	"highlights" jsonb NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "innings_summaries_match_id_innings_pk" PRIMARY KEY("match_id","innings")
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" text PRIMARY KEY NOT NULL,
	"team_a" text NOT NULL,
	"team_b" text NOT NULL,
	"status" text DEFAULT 'live' NOT NULL,
	"last_seq" integer DEFAULT 0 NOT NULL,
	"state" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "predictions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"match_id" text NOT NULL,
	"innings" integer NOT NULL,
	"over" integer NOT NULL,
	"bucket" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"points" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "predictions_one_per_over" UNIQUE("user_id","match_id","innings","over"),
	CONSTRAINT "predictions_bucket_valid" CHECK ("predictions"."bucket" in ('0-5', '6-10', '11+'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'fan' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_role_valid" CHECK ("users"."role" in ('fan', 'admin')),
	CONSTRAINT "users_email_lowercase" CHECK ("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
ALTER TABLE "balls" ADD CONSTRAINT "balls_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "innings_summaries" ADD CONSTRAINT "innings_summaries_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "balls_innings_idx" ON "balls" USING btree ("match_id","innings");--> statement-breakpoint
CREATE INDEX "chat_messages_match_idx" ON "chat_messages" USING btree ("match_id","id");--> statement-breakpoint
CREATE INDEX "predictions_over_idx" ON "predictions" USING btree ("match_id","innings","over");