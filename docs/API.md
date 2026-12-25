# API reference
Every route, the WebSocket messages and the rules behind them. How it works inside is in [ARCHITECTURE.md](../ARCHITECTURE.md).

## REST
Errors are always `{ "error": "message" }`.

| Request | Response |
|---|---|
| `GET /api/health` | `{ "status": "ok" }` |
| `GET /api/matches` | `{ "matches": [...] }` with the current score |
| `GET /api/matches/:id` | one match plus `scorecard` for the innings of the current match, and `firstSeq`, the `seq` of that match's first ball |
| `GET /api/matches/:id/balls?since=<seq>` | `{ "balls": [...] }`: every ball after `seq`, in order. `since` defaults to 0; a bad value is a 400 |
| `POST /api/auth/signup` `{ email, password, name }`, optional `avatar` | 201 `{ token, user }`. Bad input 400, email already used 409 |
| `POST /api/auth/login` `{ email, password }` | 200 `{ token, user }`. Wrong details 401, too many wrong passwords 429 |
| `GET /api/auth/me` (token) | `{ user }` |
| `POST /api/matches/:id/simulate` `{ balls? }` (admin) | Bowls 1 to 6 extra balls now (default 1) and returns `{ "balls": [...] }`. No token 401, not an admin 403 |
| `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (token) | 201 `{ prediction }`. Bad input 400, over already started or already predicted 409 |
| `GET /api/matches/:id/predictions/me` (token) | `{ predictions }`: your latest 20 |
| `GET /api/matches/:id/predictions/votes?innings=&over=` (token) | `{ votes: { "0-5": 3, "6-10": 7, "11+": 2 } }`: how all fans voted. 403 until you have predicted that over yourself |
| `GET /api/matches/:id/leaderboard` | `{ leaderboard: [{ rank, userId, name, avatar, points, exact }] }`: top 50 |
| `POST /api/matches/:id/chat` `{ text }` (token) | 201 `{ message }`. 1 to 300 characters, otherwise 400. Banned from the chat 403, abusive 422, more than 5 in 10 s 429 with `Retry-After` |
| `POST /api/matches/:id/ask` `{ question }` | `{ answer, sources, asOf }`. `sources` are the facts behind the answer, empty for a refusal, which is also a 200. `asOf` is the moment it belongs to, such as `82/3 after 9.4 overs`. 1 to 200 characters, otherwise 400. More than 20 a minute from one address 429 |
| `GET /api/matches/:id/chat?before=` | `{ messages }`: the latest 50, oldest first. With `before`, the 50 just before that message id. Less than 50 means there are no older ones |
| `GET /api/matches/:id/summaries` | `{ summaries: [{ innings, battingTeam, score, summary, highlights, source }] }`: the two innings that ended last, newest first. `highlights` always has 3 entries `{ text, player, team }`, where `player` and `team` are `null` if it isn't about one player. `source` is `ai` or `template` |
| `DELETE /api/matches/:id/chat/:messageId` (admin) | Removes a message for everyone |
| `GET /api/admin/status` (admin) | `{ fansOnline, users, banned, predictions, messages, ai: [{ feature, used, limit }] }`. `ai` counts today's calls |
| `GET /api/admin/charts?range=&offset=` (admin) | `{ activity, picks, overs, fans }` for the graphs. `range` is `24h` or `7d`. `offset` is the admin's time zone in minutes ahead of UTC (India: 330), so a day starts at their midnight |
| `GET /api/admin/users?search=&filter=&page=` (admin) | `{ users, total, page, pageSize }`: 20 a page, newest first. `search` looks in names and emails, `filter` is `all`, `fans` or `banned` |
| `GET /api/admin/users/:id` (admin) | `{ user }` with points, predictions (exact, close, missed) and the latest 5 messages. Unknown user 404 |
| `PATCH /api/admin/users/:id` `{ name?, avatar?, chatBanned? }` (admin) | `{ user }`. Bad input 400, the admin account itself 403 |

Send the token as `Authorization: Bearer <token>`. It lasts 7 days. `user` is `{ id, email, name, role, avatar }`, and `role` is `fan` or `admin`.

### WebSocket
Connect to `/ws?matchId=<id>&since=<seq>`. Every ball after `seq` arrives first, in order, followed by live balls.
- Each ball is one JSON message with the shape below, sent once.
- After each over there is also `{ "type": "leaderboard", "matchId", "leaderboard": [...] }`. It is not replayed.
- Chat arrives as `{ "type": "chat", "id", "userId", "name", "text", "ts" }`, and removed messages as `{ "type": "chat-deleted", "id" }`. Neither is replayed.
- Shortly after an innings ends: `{ "type": "summary", "matchId", ... }` with the same fields as in the API. It is not replayed.
- Without `since`, only live balls are sent.
- A bad `since` or missing `matchId` is refused with 400, an unknown match with 404.

### Ball message
```json
{
  "type": "ball", "matchId": "demo", "seq": 1042, "innings": 9, "over": 4, "legalBall": 3,
  "batter": "Rohit Sharma", "nonStriker": "Quinton de Kock", "bowler": "Vaibhav Arora",
  "runs": 1, "batRuns": 0, "extras": 1, "extraType": "wide", "isLegal": false, "wicket": null, "endsOver": false,
  "score": { "runs": 31, "wickets": 1, "legalBalls": 21, "overs": "3.3", "runRate": 8.86, "target": null },
  "commentary": "Arora starts with a wide to Sharma.", "commentarySource": "ai", "ts": "2026-12-23T10:00:00.000Z"
}
```
- `seq` goes up by exactly 1 per ball and never resets.
- `innings` never resets either: 1 and 2 are the first match, 3 and 4 the second.
- `over` is 1-based. `legalBall` counts legal balls in the over so far.
- `commentarySource` is `ai` or `template`.
- `runs` is the total for the delivery, extras included. Wides and no-balls aren't legal balls.

## Rules

### Prediction rules
- `bucket` is `0-5`, `6-10` or `11+`: all runs in the over, extras included.
- Any over that hasn't started is open, in the current or the next innings. An over starts with its first delivery, even a wide.
- One prediction per fan per over, and it can't be changed.
- Scored when the over ends: 10 for the right bucket, 3 for the one next to it on either side, otherwise 0.
- If an innings ends mid-over, that over is scored as it stands. Predictions for overs never bowled become `void`.

### Chat moderation
- Clear abuse (English and Hinglish) is blocked by a local word list. Everything else is judged by AI.
- Three models are tried in order, with 1.5 s in total. If none answers, a stricter word list decides, so the chat keeps working.
- The rate limit is a sliding window in Redis, shared by all server instances. Blocked messages count.
- A sticker is a normal message with one of eight fixed texts (`shared/src/stickers.ts`), which the browser draws as a picture. These exact texts skip the AI check, but count towards the rate limit.

### Auth and roles
- Passwords are hashed with argon2id. Ten wrong passwords for one email from one address block that pair for 15 minutes.
- `avatar` is one of `bat`, `trophy`, `lion`, `tiger`, `eagle`, `fire`, `lightning`, `crown`, or `null`. The picture shows next to the fan's name in the chat and on the leaderboard. Without one, the first letter of the name shows instead. The admin account always has `admin` (our own badge: a gold shield with the Krikbuzz ball). Signup refuses that value with a 400, so nobody can pretend to be the admin.
- Everyone who signs up is a fan. The only admin is the account in `ADMIN_EMAIL` and `ADMIN_PASSWORD`, set up each time the server starts.
- The role is read from the database on every request, not from the token.
- An admin can ban a fan from the chat. It counts from the next message. The fan can still log in, watch, predict and ask.
