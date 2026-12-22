ALTER TABLE "users" DROP CONSTRAINT "users_favourite_team_valid";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "avatar" text;--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "favourite_team";