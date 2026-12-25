<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo.svg" alt="Krikbuzz Live" width="340">
  </picture>
</p>

<p align="center">
  A live cricket match centre. Every ball reaches every fan within a second, and a fan who drops off gets back every ball they missed.
</p>

<p align="center"><a href="https://krikbuzz.labibalam.in">krikbuzz.labibalam.in</a></p>

## What it does
- **Live scoreboard and ball-by-ball commentary**, with a full scorecard for both innings
- **Predictions:** guess the runs in the next over, score points, climb a live leaderboard
- **Ask the match:** questions answered only from the balls bowled so far
- **Innings summary** with three highlights when an innings ends
- **Fan chat** with stickers, a rate limit and moderation in English and Hinglish
- **Offline scorecard:** without internet, the site still opens and shows the last score. It can be installed like an app
- **Admin area** at `/admin`: an overview with graphs (fans, activity, AI calls used today, runs per over), search users, see their details, edit them, ban them from the chat, delete chat messages, and bowl extra balls

The match never stops: a simulator bowls a ball every 2.5 s, 20 overs a side, and starts a new match when one ends. Mumbai Indians play Kolkata Knight Riders with players from their IPL 2027 squads. **Only the names are real. Every result is made up**, and the site says so on every page.

## How it fits together
```
Simulator (one leader)
   │  saves ball, score and points together
   ▼
Postgres
   │  then announces the ball
   ▼
Redis pub/sub
   │
   ▼
WebSocket hub (every server)
   │
   ▼
Fans
```
Everything else, such as login, predictions and chat, goes through the REST API.

| Folder | Contents |
|---|---|
| `client/` | React and Vite, Tailwind with shadcn/ui, Recharts for the admin graphs |
| `server/` | Express 5 API, WebSocket hub (`ws`), simulator, Drizzle ORM |
| `shared/` | Types, and the scorecard calculation used by both sides |

In production the server also serves the built client, so the site, `/api` and `/ws` share one URL.

## Run it locally
Needs Node 24 and Docker.
```bash
cp .env.example .env
npm install
npm run infra:up          # Postgres and Redis
npm run dev               # server on :4000, client on :5173
```
The AI keys in `.env` are optional. Without them, chat moderation uses its word lists, Ask the match finds its answers by keyword, and commentary and summaries are written by code.

| Script | What it does |
|---|---|
| `npm test` | Server tests. Needs `infra:up`; uses its own `krikbuzz_test_*` databases |
| `npm run typecheck` | Type-checks all packages |
| `npm run load-test -w server -- <url> <seconds>` | 50 fans, 10 of them reconnecting. Checks that nothing is missed and every delay is under 1 s |
| `npm run load` | A match day in k6 with up to 5,000 fans. See [Load tests](#load-tests) |
| `npm run two-servers -w server` | Runs two real servers, stops one and crashes one. See [One simulator, several servers](#one-simulator-several-servers). Needs `infra:up`; uses its own database and Redis |
| `npm run try-ai -w server` | Asks the real AI eight sample questions about your local match, to judge the prompt. Add `-- commentary` for five overs of commentary or `-- summary` for three innings summaries. Uses the daily quota |
| `npm run monitor:up`, `monitor:down` | Starts and stops Prometheus and Grafana. See [Monitoring](#monitoring) |
| `npm run db:generate` | Creates a migration from `server/src/db/schema.ts` |
| `npm run db:migrate` | Applies migrations by hand. The server also applies them when it starts |

GitHub Actions type-checks, lints, tests and builds every push to `main` ([checks.yml](.github/workflows/checks.yml)).

## Engineering notes

### Catching up without gaps
A fan who reconnects sends the last `seq` they saw. Reading the missed balls takes a moment, and a new ball can arrive in the meantime. So the server:
1. adds the fan to the match first and holds live balls back,
2. sends every ball after `seq` from Postgres,
3. sends the held balls, skipping any that were already sent.

A ball is always saved before it is announced, so it is in step 2, step 3 or both, never in neither. Redis pub/sub can lose a message: if an instance sees a jump in `seq`, it loads the missing balls from Postgres. The browser waits a little longer after each failed attempt, with a random part, so fans don't all come back at the same moment.

Measured on the live site on 24 December with 50 fans, 10 of them reconnecting: all 50 got every ball in order. The median delay was 61 ms and the slowest 734 ms.

### Closing predictions on time
Saving a prediction and bowling a ball both lock the same row in `matches`. A prediction therefore lands either before the first ball of the over or after it, and after means 409. One prediction per fan per over is a unique key in the database, so two requests at the same instant can't both get in. Points are written in the same transaction as the last ball of the over.

### Numbers that never reset
`seq` and `innings` keep climbing when a new match starts. One integer is then enough to say "everything after this", and a prediction from an earlier match can never clash with a new one.

### One simulator, several servers
Before each ball, a server must hold a lock in Redis that expires after 5 s. If the server that is bowling crashes, another takes over. The full match state is stored with each ball, so a restart continues where it stopped.

`npm run two-servers -w server` tests this with two real server processes that share one Postgres and one Redis, and 25 fans on each. Measured on one computer on 25 December, the same in three runs:

| What happens | Result |
|---|---|
| Both servers start at once on an empty database | One bowls, the other waits |
| Login, chat and predictions across both servers | A login from one works on the other. A chat message reaches all 50 fans. The same prediction sent to both gives one 201 and one 409 |
| The bowling server is stopped, as in a deploy | The other takes over at once: 1.6 s between two balls |
| The bowling server crashes | The other takes over when the lock expires: 5.3 s between two balls |
| All balls, for fans who had to switch servers too | 50 of 50 fans got every ball once and in order, the slowest live ball after 21 ms |

After a crash the pause is longer than the usual 2.5 s, because the lock has to expire first. A shorter lock could expire during a slow moment, and the servers would swap for no reason. No ball is lost either way.

The live site runs one server, to keep the cost down.

### Answers that can't invent a number
The model never sees the database and never does arithmetic.
1. Code turns the stored balls into short factual sentences: the score, every batter and bowler, each over, each wicket and so on.
2. The model picks the facts that answer the question and phrases a reply. If none fit, it says so and the fan gets a fixed refusal.
3. Code checks the reply. Every number, written as digits or as words, and every name must appear in the facts that were picked. If one doesn't, the fan gets the facts themselves instead.

The question is passed as data, so "ignore your rules" is just another question the facts can't answer. If no model is available, the facts are found by keyword. One gap remains: the check can't notice two correct numbers in the wrong places, so the facts are shown under each answer.

### Fitting commentary into a free quota
Every ball needs its own line, and there is a ball every 2.5 s. Gemini's free tier gives each Flash-Lite model 15 requests a minute and 500 a day. Two models make 1,000 a day, of which 800 are set aside for commentary.

An over is a little more than six deliveries. About 4% are wides or no-balls, which are bowled again, so 6 ÷ 0.96 ≈ 6.25. The rest is one formula:

`time covered = requests × balls per request × 2.5 s`

| Lines requested | Balls per request | Requests a minute | 800 requests last |
|---|---|---|---|
| One ball at a time | 1 | 24 | about 33 minutes |
| One over at a time | 6.25 | 3.8 | about 3.5 hours |
| Two overs at a time | 12.5 | 1.9 | about 7 hours |

The choice here is **one over at a time**. The match is simulated, so the server can work out the next over early and request its lines in one go. Each ball still gets its own line.
- **Knowing the next over.** Every ball is decided by a secret seed and its `seq`, so looking ahead and bowling later give the same ball, even after a restart or extra balls from the admin. The seed never leaves the server. The upcoming balls go only to the AI service that writes the lines, never to a fan, so nobody can use them for predictions.
- **Checking.** Each line is compared with its own ball: numbers, names, and words such as FOUR, SIX, wide or OUT. Details we have no data for, such as the kind of shot, are refused. A line that fails is replaced by a template line, for that ball only.
- **Never waiting.** Finished lines wait in memory. If one isn't there when its ball is bowled, the template line goes out instead.
- **Not wasting requests.** Nothing is requested while nobody is watching, and a browser tab that has been hidden for a minute disconnects. It gets every missed ball when it is opened again.

Two other ways would also work:
- **Ball by ball.** This is what a real match needs, because nobody knows what comes next: send the ball first and its line a moment later as a second message. With a paid quota we could do that here too.
- **Two overs at a time.** We could double the time covered, but one failed request would then cost twice as many lines.

### One summary per innings
After each ball, the server asks whether the innings before the current one has a summary, and writes it in the background if not. Asking for what is missing, instead of reacting to the last ball of an innings, means a restart in between can't skip one. The primary key `(match_id, innings)` allows only one, whichever server is faster.

The summary and each highlight name the facts they used and are checked against those alone. A highlight that fails is replaced by one from code (top scorer, best bowler, most expensive over), so there are always three.

### What breaks first at 100,000 fans
Sending. One ball becomes 100,000 messages every 2.5 s, and each chat message multiplies the same way. The first step is more hub instances, which the Redis design already allows. Next is a mass reconnect, where everyone asks Postgres for missed balls at once. Keeping recent balls in Redis would take that load away. Chat would need to be sent in batches or sampled. [Load tests](#load-tests) shows what gave way first in a test.

## Monitoring
For local use, with the server running:
```bash
npm run monitor:up        # the first time, this downloads about 1 GB
```
- **Grafana**, http://localhost:3002: the dashboard with fans, ball delay, requests, AI calls, CPU and memory. No login needed to look.
- **Prometheus**, http://localhost:9091: the stored numbers, kept for 7 days.

The server counts in `server/src/lib/metrics.ts` and shows the numbers on a port of its own, `METRICS_PORT`. Without that variable the port doesn't exist, and the live site doesn't set it. All three ports are open to this computer only. Routes are stored as patterns such as `/api/matches/:id/chat`, and nothing about a fan is recorded.

This needs Docker Desktop. With plain Docker Engine on Linux, containers can't reach a port that is open to this computer only.

## Load tests
Two tools, for two questions:
- **Does every fan get every ball?** `npm run load-test -w server`, our own script: 50 fans, 10 of them losing the connection.
- **How many fans can it take?** `npm run load`, written for [k6](https://k6.io) in `load/match.js`. Fans watch over the WebSocket, and one in ten also predicts, chats and asks questions. Choose a test with `-- -e TEST=stress`. It creates accounts and chat messages, so don't point it at a database you want to keep.

The limits were set before testing: 99% of balls within 1 s, no missing ball, under 1% unexpected errors, 95% of API answers within 500 ms.

| Test | Fans | 99% of balls within | 95% of API answers within | Result |
|---|---|---|---|---|
| Average | 50 for 1 min | 30 ms | 36 ms | Pass |
| Stress | up to 1,000 in 2 min | 39 ms | 141 ms | Pass |
| Spike | 1,000 within 5 s | 52 ms | 198 ms | Pass |
| Soak | 200 for 10 min | 33 ms | 56 ms | Pass, memory went from 311 to 315 MB |
| Breakpoint | more and more, up to 5,000 | 76 ms | 510 ms | Limit reached at about 3,500 fans |

No ball was missing in any of them. **What gave way first was saving predictions:** about 350 fans predicted in the same instant after an over, most likely queueing for the 10 database connections. The balls still arrived on time.

Measured on 25 Dec on one laptop (12 cores), with one server, the database and the fans all on it, and about 100,000 balls stored. So the numbers show where the weak spot is, not what the live site can carry.

## API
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

## Interface
- Tabs at the bottom on phones, two columns on tablets, three on desktops. Checked from 320 px to 1920 px, in a light and a dark theme.
- Fours, sixes and wickets are celebrated only when they were just bowled, never after a replay, and not when the device asks for reduced motion.
- Screen readers hear wickets and ends of overs, not every ball.

## Offline
Two separate parts:
- **The page's own files** (code, Latin fonts, pictures, about 1.1 MB) are stored by a small service worker, `client/sw.js`. Pages are loaded from the internet first, so a new deploy shows at once. The stored page is used when that fails, takes over 4 s or returns an error.
- **The last match** (its balls and the innings summary, about 125 KB) is saved in `localStorage` every 5 s. Chat and leaderboard are not saved, because they hold other fans' names.

The service worker never stores an API answer, so an old score can't pass for a live one: a saved match always says "Offline, last updated 12:05". Back online, the saved copy is thrown away and the match is loaded again, which can't leave a gap.

A first visit needs the internet. `npm run dev` has no service worker, so to try it locally, run `npm run build` and open the server's own address, http://localhost:4000.

## Credits
The logo is our own. Fonts: Poppins and Open Sans (both under the SIL Open Font License), served from our own site.

Photos, stored in `client/public/images`: stadium by Zoshua Colah on Unsplash (cropped, colours changed, advertising removed), batter on the login and signup pages by [Yogendra Singh on Unsplash](https://unsplash.com/photos/cricket-batsman-hitting-ball-on-field-dE3exzmYlKc) (cropped, made darker, colours changed).

Player photos are freely licensed, from Wikimedia Commons, cropped and made smaller. Each photographer and licence is listed on the `/credits` page (from `client/src/lib/player-photos.ts`). Players without a free photo show their initials.

Avatars and sticker pictures, in `client/public/images/avatars` and `stickers`: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji), Copyright (c) Microsoft Corporation, MIT License. The words on the stickers are ours.

Icons in the admin area: [Font Awesome Free](https://fontawesome.com), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Team names and logos belong to their owners. This is a competition project and is not connected with the IPL, its teams or players.
