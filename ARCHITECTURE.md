# Architecture
How Krikbuzz Live works inside, and why it was built this way. Setup and test logins are in the [README](README.md), every route is in [docs/API.md](docs/API.md).

**The three questions that shaped it**
- [How does a reconnecting fan get the missed balls?](#how-a-reconnecting-fan-gets-the-missed-balls)
- [How is the AI kept from inventing numbers?](#how-the-ai-is-kept-from-inventing-numbers)
- [What breaks first at 100,000 fans?](#what-breaks-first-at-100000-fans)

## The system
```mermaid
flowchart LR
  F["Fans<br/>React app in the browser"]
  subgraph S["Node server, one process"]
    HUB["WebSocket hub<br/>ws"]
    SIM["Simulator<br/>only the leader bowls"]
    API["REST API<br/>Express 5"]
    AI["AI helpers<br/>used by API and simulator"]
  end
  RD[("Redis<br/>pub/sub, leader lock,<br/>rate limits, AI counters")]
  PG[("Postgres<br/>users, balls,<br/>predictions, chat")]
  LLM["Gemini and Groq"]

  F <-->|"live balls, chat"| HUB
  F <-->|"requests"| API
  HUB <-->|"news"| RD
  HUB <-->|"missed balls"| PG
  SIM -->|"2. publish"| RD
  SIM -->|"1. save"| PG
  API <--> RD
  API <--> PG
  AI <-->|"daily budget"| RD
  AI <--> LLM
```
- **Postgres is the truth.** Everything that must not be lost is there.
- **Redis is the messenger.** It carries news between servers and holds short-lived counters. If it loses a message, the ball is still in Postgres.
- **The match never waits for the AI.** The simulator only starts the AI helpers in the background. They prepare the facts and check what the AI writes.
- **One URL.** In production the server also serves the built site, so there is one deploy and no cross-origin setup.

## The life of a ball
```mermaid
sequenceDiagram
  participant S as Simulator
  participant P as Postgres
  participant R as Redis
  participant H as WebSocket hub
  participant F as Fans
  Note over S,F: Every 2.5 s
  S->>R: Am I still the leader?
  R-->>S: Yes
  S->>P: Save the ball and the new score (one transaction)
  P-->>S: Saved
  S->>R: Publish the ball
  R->>H: Ball
  H->>F: Ball
  Note over S,F: The last ball of an over also saves the prediction points, in the same transaction.<br/>Then the new leaderboard goes out the same way
```
The ball, the state of the match and the prediction points are saved together: all of them or none. If the server stops halfway, nothing is half done, and the next start continues from the stored state.

The next ball is planned from the time the last one was due, not from when it was finished, so small delays don't add up.

## Data model
```mermaid
erDiagram
  users ||--o{ predictions : makes
  users ||--o{ chat_messages : writes
  matches ||--o{ balls : has
  matches ||--o{ predictions : has
  matches ||--o{ chat_messages : has
  matches ||--o{ innings_summaries : has

  users {
    int id PK
    text email UK
    text name
    text password_hash
    text role "fan or admin"
    timestamp chat_banned_at "null: may chat"
  }
  matches {
    text id PK "demo"
    int last_seq "newest ball"
    jsonb state "all the next ball needs"
    text seed "secret, decides future balls"
  }
  balls {
    text match_id PK, FK
    int seq PK
    int innings
    int over
    int runs "extras included"
    bool is_legal
    jsonb wicket
    text commentary
  }
  predictions {
    int id PK
    int user_id FK
    text match_id FK
    int innings
    int over
    text bucket "0-5, 6-10 or 11+"
    text status "pending, scored or void"
    int points
  }
  chat_messages {
    int id PK
    text match_id FK
    int user_id FK
    text text
  }
  innings_summaries {
    text match_id PK, FK
    int innings PK
    text summary
    jsonb highlights
  }
```
The database guards the important rules itself, so a bug in the code or two requests at the same instant can't break them:

| Rule | How the database enforces it |
|---|---|
| No ball twice | Primary key `(match_id, seq)`. It is also the index that makes "every ball after `seq`" fast |
| One prediction per fan per over | Unique key `(user_id, match_id, innings, over)` |
| One summary per innings | Primary key `(match_id, innings)` |
| Runs always add up | Check: `runs = bat_runs + extras` |

**Numbers that never reset.** `seq` and `innings` keep climbing when a new match starts. One integer is then enough to say "everything after this", and a prediction from an earlier match can never clash with a new one. The page turns innings 13 into "Match 7, 1st innings".

**The leaderboard is not a table.** It is added up from the predictions each time, so the two can never disagree.

## How a reconnecting fan gets the missed balls
The browser remembers the last `seq` it saw and sends it when it reconnects. Reading the missed balls takes a moment, and a new ball can arrive in the meantime. This order closes that gap:
```mermaid
sequenceDiagram
  participant F as Fan
  participant H as Hub
  participant P as Postgres
  F->>H: Connect with since=100
  Note over H: 1. Join the match first.<br/>Live balls now wait in a list
  H->>P: 2. Every ball after 100?
  Note over H: Live ball 104 arrives and waits
  P-->>H: 101, 102, 103, 104
  H->>F: 101, 102, 103, 104
  Note over H: 3. Send the waiting balls,<br/>skip 104: already sent
  H->>F: Live again: 105, 106, ...
```
**Why nothing can be missed:** a ball is saved before it is announced. So each ball is found in step 2, waits for step 3, or both. It is never in neither, and `seq` removes the doubles.

- **Redis loses a message:** if a hub sees a jump in `seq`, it loads the missing balls from Postgres.
- **Many fans return at once:** the browser waits longer after each failed attempt, with a random part, so they don't all come back at the same moment.
- **A fan is too slow:** past 1 MB of unsent data the connection is closed. The browser comes back with `since`, so no ball is lost.
- **A phone loses signal without saying so:** a ping every 25 s finds out.

Code: `server/src/ws/hub.ts` and `client/src/hooks/use-match-socket.ts`.

## Closing predictions on time
Saving a prediction and bowling a ball both lock the same row in `matches`. A prediction therefore lands either before the first ball of the over or after it, and after means 409. Many fans can predict at once, because they share the lock; only the ball needs it alone.

Points are written in the same transaction as the last ball of the over, so an over can't end without being scored.

Code: `server/src/predictions/predictions.ts` and `server/src/sim/bowlNext.ts`.

## How the AI is kept from inventing numbers
The model never sees the database and never does arithmetic. It may only choose facts and phrase them.
```mermaid
flowchart TD
  Q["Question from a fan"] --> C["Code turns the stored balls<br/>into true sentences: facts"]
  C --> M["AI picks the facts that fit<br/>and phrases an answer"]
  M --> A{"Do any facts fit?"}
  A -->|no| R["Fixed refusal"]
  A -->|yes| K{"Code checks: is every<br/>number and name<br/>in those facts?"}
  K -->|yes| O["Answer, with its facts shown below"]
  K -->|no| T["The facts themselves"]
  C -.->|"no AI available"| W{"Code looks for facts<br/>by keyword. Any found?"}
  W -->|yes| T
  W -->|no| R
```
- The check reads digits and words, so "thirty-two" counts as 32.
- The question is passed as data, so "ignore your rules" is just another question the facts can't answer.
- **One gap remains:** the check can't notice two correct numbers in the wrong places. That is why the facts are shown under each answer.

Code: `server/src/ai/facts.ts`, `ask.ts` and `check.ts`. Commentary and summaries are checked in the same way.

## Fitting commentary into a free quota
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

## One summary per innings
After each ball, the server asks whether the innings before the current one has a summary, and writes it in the background if not. Asking for what is missing, instead of reacting to the last ball of an innings, means a restart in between can't skip one.

The summary and each highlight name the facts they used and are checked against those alone. A highlight that fails is replaced by one from code (top scorer, best bowler, most expensive over), so there are always three.

## One simulator, several servers
```mermaid
flowchart LR
  SA["Server A: simulator<br/>holds the lock, bowls"] -->|"publish"| R[("Redis")]
  SB["Server B: simulator<br/>waits for the lock"] -.->|"asks every 0.5 s"| R
  R -->|"every ball"| HA["Server A: hub"] --> FA["Fans of A"]
  R -->|"every ball"| HB["Server B: hub"] --> FB["Fans of B"]
```
Before each ball, a server must hold a lock in Redis that expires after 5 s. On a deploy the lock is handed over at once. After a crash the other server takes over when the lock expires, which took 5.3 s in [the test](docs/TESTING.md#two-servers). A shorter lock could expire during a slow moment, and the servers would swap for no reason. No ball is lost either way.

The live site runs one server, to keep the cost down.

## Asking by voice
Listening and reading aloud are done by the browser (`SpeechRecognition` and `speechSynthesis`), so there is no audio on our server, no extra service and no cost.

- **A spoken question becomes text** and takes the same way as a typed one: `POST /ask`, the same limit, the same facts, the same number check. The browser reads exactly the answer that passed the check.
- **Browsers don't always say when they are done.** So we stop by ourselves: 10 s without a first word, or 4 s after the last one.
- **The microphone never stays open unnoticed.** It stops when the fan opens another section or browser tab, leaves the page or picks another question. A voice that is reading stops before the microphone starts, or it would hear itself.
- **What we pay:** it doesn't work in every browser. Without speech recognition, as in Firefox, there is no microphone button. Brave has the button but blocks the speech service, so the fan is told to try Chrome. Typing always works. The browser may send the audio to its own speech service, and a line under the box says so while it listens.

Code: `client/src/hooks/use-voice.ts` and `use-read-aloud.ts`.

## Offline
- **The page's own files** (code, Latin fonts, pictures, about 1.1 MB) are stored by a small service worker, `client/sw.js`. Pages are loaded from the internet first, so a new deploy shows at once. The stored page is used when that fails, takes over 4 s or returns an error.
- **The last match** (its balls and the innings summary, about 125 KB) is saved in `localStorage` every 5 s. Chat and leaderboard are not saved, because they hold other fans' names.

The service worker never stores an API answer, so an old score can't pass for a live one: a saved match always says "Offline, last updated 12:05". Back online, the saved copy is thrown away and the match is loaded again, which can't leave a gap.

A first visit needs the internet. `npm run dev` has no service worker. To try it locally, run `npm run build` and open http://localhost:4000.

## Security
- **Passwords** are hashed with argon2id. Ten wrong ones for one email from one address block that pair for 15 minutes.
- **Roles** are read from the database on every request, not from the token, so a change counts at once. Signup can only create fans. The one admin comes from the server's settings.
- **The demo fan** has a public password, so it is a normal fan with no extra rights. Every start resets its name, picture and password and lifts a chat ban, in case a visitor or the public admin login changed them.
- **Input** is checked with zod on every route. The database checks the most important rules again.
- **Limits:** chat, login and Ask are rate limited in Redis, so the limits hold across servers.
- **Secrets** are only in the environment. The server refuses to start in production with the example values.
- **Future balls** are decided by a secret seed that never leaves the server, so nobody can cheat at predictions.

## Choices and trade-offs

| Choice | Why | What it costs |
|---|---|---|
| **WebSockets**, not polling | A ball is sent once, when it happens. 50 fans polling every second would mean 50 requests a second for one ball every 2.5 s | Open connections need pings, reconnects and a replay |
| **Postgres**, not MongoDB | Ball, score and points must be saved together, and unique keys stop double predictions | Changes to tables need migrations |
| **Redis pub/sub**, not a queue that stores messages | Simple and fast. Balls are already safe in Postgres | It can lose a message, so the hub must notice gaps |
| **One process** for API, hub and simulator | One deploy, one small bill, easy to follow | They can't be scaled apart yet, and a deploy reconnects everyone |
| **Commentary one over ahead** | One AI request instead of about six, so the free quota lasts | Works only because the match is simulated |
| **Free AI models with fallbacks in code** | Costs nothing, and every feature still works when no model answers | Template lines sound less lively |
| **Moderation before a message is shown** | Nobody sees the abuse, not even for a second | Sending can take up to about 1.5 s longer, and a harmless message is blocked now and then |
| **The browser's own speech recognition**, not a speech service on our server | Free, and no audio reaches our server | Not in every browser, and how well it hears is up to the browser |
| **Login token for 7 days in `localStorage`** | Simple, and a reload doesn't log the fan out | It can't be recalled one by one, and a script injected into the page could read it. The security headers limit that |
| **Every ball kept forever** | Any `since` works, and every number can be checked | About 35,000 rows a day. A real product would archive old matches |

## What breaks first at 100,000 fans
**Sending.** One ball becomes 100,000 messages every 2.5 s, and each chat message multiplies the same way. In this order:

| What breaks | What to do |
|---|---|
| 1. One server can't send that many messages | More hub servers behind a load balancer. The Redis design already allows it |
| 2. Everyone reconnects at once and asks Postgres for missed balls | Keep the recent balls in Redis |
| 3. Chat: every message goes to everyone | Send in batches, show a sample, or split fans into rooms |
| 4. Many predictions at the end of an over | More database connections through a pooler, and saving in batches |

The [load test](docs/TESTING.md#load-tests) found number 4 first, because one laptop with 3,500 fans never got near the limit for sending: about 350 fans predicted in the same instant and most likely queued for the 10 database connections. The balls still arrived on time.
