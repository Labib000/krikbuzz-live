# Krikbuzz Live

Real-time cricket match centre with AI: live scoreboard, ball-by-ball feed, predictions, leaderboard, fan chat and "Ask the match".

## Stack
- **client/**: React + Vite (TypeScript), mobile-first
- **server/**: Express 5 API + `ws` WebSocket hub + ball simulator
- **shared/**: types shared by client and server
- Postgres (Drizzle ORM), Redis (pub/sub), Gemini and Groq (commentary, Q&A, moderation)
- One deployment: in production the server also serves the built client, so the site, `/api` and `/ws` share one URL

## Local setup
```bash
cp .env.example .env
npm install
npm run infra:up          # postgres + redis in Docker
npm run dev               # server :4000, client :5173
```

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | shared (watch) + server + client |
| `npm test` | server tests (vitest + supertest); needs `infra:up`, uses its own `krikbuzz_test_*` databases |
| `npm run load-test -w server -- <url> <seconds>` | 50 fans, 10 of them reconnecting; checks that nothing is missed and every delay is under 1 s |
| `npm run typecheck` | type-check all packages |
| `npm run db:generate` | generate a migration from `server/src/db/schema.ts` |
| `npm run db:migrate` | apply migrations by hand (the server also applies them at startup) |
# krikbuzz-live

## API
Errors are always `{ "error": "message" }`.

| Request | Response |
|---|---|
| `GET /api/health` | `{ "status": "ok" }` |
| `GET /api/matches` | `{ "matches": [...] }` with the current score |
| `GET /api/matches/:id` | one match plus `scorecard` for the innings of the current match |
| `GET /api/matches/:id/balls?since=<seq>` | `{ "balls": [...] }`: every ball after `seq`, in order. `since` defaults to 0; a bad value is a 400 |
| `POST /api/auth/signup` `{ email, password, name }` | 201 `{ token, user }`. Bad input 400, email already used 409 |
| `POST /api/auth/login` `{ email, password }` | 200 `{ token, user }`. Wrong details 401, too many wrong passwords 429 |
| `GET /api/auth/me` (token) | `{ user }` |
| `POST /api/matches/:id/simulate` `{ balls? }` (admin) | Bowls 1 to 6 extra balls now (default 1) and returns `{ "balls": [...] }`. No token 401, not an admin 403 |
| `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (token) | 201 `{ prediction }`. Bad input 400, over already started or already predicted 409 |
| `GET /api/matches/:id/predictions/me` (token) | `{ predictions }`: your latest 20 |
| `GET /api/matches/:id/leaderboard` | `{ leaderboard: [{ rank, userId, name, points, exact }] }`: top 50 |

Send the token as `Authorization: Bearer <token>`. It lasts 7 days. `user` is `{ id, email, name, role }`, and `role` is `fan` or `admin`.

### WebSocket
Connect to `/ws?matchId=<id>&since=<seq>`. Every ball after `seq` arrives first, in order, followed by live balls.
- Each ball is one JSON message with the shape below, sent once.
- After each over there is also `{ "type": "leaderboard", "matchId", "leaderboard": [...] }`. It is not replayed.
- Without `since`, only live balls are sent.
- A bad `since` or missing `matchId` is refused with 400, an unknown match with 404.

### Ball
```json
{
  "type": "ball", "matchId": "demo", "seq": 1042, "innings": 9, "over": 4, "legalBall": 3,
  "batter": "A. Rao", "nonStriker": "K. Bedi", "bowler": "Y. Chauhan",
  "runs": 1, "batRuns": 0, "extras": 1, "extraType": "wide", "isLegal": false, "wicket": null, "endsOver": false,
  "score": { "runs": 31, "wickets": 1, "legalBalls": 21, "overs": "3.3", "runRate": 8.86, "target": null },
  "commentary": "Y. Chauhan to A. Rao, wide.", "commentarySource": "template", "ts": "2026-12-23T10:00:00.000Z"
}
```
- `seq` goes up by exactly 1 per ball and never resets.
- `innings` never resets either: 1 and 2 are the first match, 3 and 4 the second.
- `over` is 1-based. `legalBall` counts legal balls in the over so far.
- `runs` is the total for the delivery, extras included. Wides and no-balls aren't legal balls.

## Prediction rules
- `bucket` is `0-5`, `6-10` or `11+`: all runs in the over, extras included.
- Any over that hasn't started is open, in the current or the next innings. An over starts with its first delivery, even a wide.
- One prediction per fan per over, and it can't be changed.
- Scored when the over ends: 10 for the right bucket, 3 for the one next to it on either side, otherwise 0.
- If an innings ends mid-over, that over is scored as it stands. Predictions for overs never bowled become `void`.

## How the simulator works
- The `demo` match loops forever: 20 overs a side, one ball every 2.5 s, fictional teams.
- Each ball and the new match state are saved in one transaction, then published on Redis. A restart resumes from the database.
- With several server instances, a Redis lock picks the one that bowls. If it crashes, another takes over after about 5 s.

## How realtime works
- Each ball is saved to Postgres, then published on Redis. Every server instance passes it on to its own fans.
- On connect, the server holds live balls, replays the missed ones from Postgres, then sends the held ones and skips duplicates by `seq`.
- Redis pub/sub can lose a message. If an instance sees a jump in `seq`, it loads the missing balls from Postgres.
- The browser reconnects by itself with its last `seq`, waiting a little longer (with a random part) after each failure.

## Auth and roles
- Passwords are hashed with argon2id. Ten wrong passwords for one email from one address block that pair for 15 minutes.
- Everyone who signs up is a fan. The only admin is the account in `ADMIN_EMAIL` and `ADMIN_PASSWORD`, set up each time the server starts.
- The role is read from the database on every request, not from the token.
