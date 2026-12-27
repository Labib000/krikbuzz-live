# Tests, load tests and monitoring

| Question | Command | Where it runs |
|---|---|---|
| Do the rules and the API contract hold? | `npm test` (233 tests) | Locally and on every push |
| Does every fan get every ball within 1 s? | `npm run load-test -w server -- <url> <seconds>` | Locally and against the live site |
| Does it survive a deploy and a crash with two servers? | `npm run two-servers -w server` | Locally |
| How many fans can one server take? | `npm run load` (k6) | Locally |

The server tests use a real Postgres and Redis, so locks and unique keys are really tested. The AI is always a fake one: the tests never spend quota and never fail because a model had a bad day.

**Voice Ask** was played through in Chromium, WebKit (the engine of Safari) and Firefox with a pretend microphone and voice: a blocked microphone, silence, a browser that never answers, a double tap, changing the section or browser tab while listening, waiting or reading, and asking again after an error. These runs are not part of `npm test`, and they can't show how well a real browser hears.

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

### Tests on the live site
`npm run load-test` against https://krikbuzz.labibalam.in, from a laptop in India to the server in Singapore, on Wi-Fi unless the table says otherwise. All 50 fans got every ball once and in order in every run.

| Run | Median delay | Slowest ball | Under 1 s |
|---|---|---|---|
| 24 Dec | 61 ms | 734 ms | Yes |
| 25 Dec, 1 | 63 ms | 1,093 ms | No |
| 25 Dec, 2 | 81 ms | 1,614 ms | No |
| 25 Dec, 3 | 40 ms | 520 ms | Yes |
| 25 Dec, 4 | 48 ms | 775 ms | Yes |
| 27 Dec, 1 | 106 ms | 1,433 ms | No |
| 27 Dec, 2 | 101 ms | 10,348 ms | No |
| 27 Dec, 3, phone hotspot | 55 ms | 426 ms | Yes |
| 27 Dec, 4, phone hotspot | 49 ms | 325 ms | Yes |

The first three runs on 27 December used a copy of the script that also recorded the quickest fan for each ball.

**Why four runs were too slow:** most likely the laptop's Wi-Fi.
- **25 December:** in a separate measurement, each late ball had already reached other fans within 0.3 s, so the server had sent it on time. Connections to an unrelated server stalled in the same minute, and the Wi-Fi lost 11% of its packets during runs 3 and 4.
- **27 December:** in run 2 the balls stalled for 9.2 s, and a ping to an unrelated server stalled for 9.3 s in the same minute. The Wi-Fi lost 14% of its packets. On a phone hotspot, which lost none, both runs passed.

Also checked there on 25 and 27 December, all as expected:
- **Accounts:** signup, login, and a signup that asks for the admin role (it still becomes a fan). Admin routes answer 401 to a visitor and 403 to a fan.
- **Match:** the score, overs and run rate of 700 balls in a row, recounted from the raw balls. 400 balls in a row, never more than 2.6 s apart while the server was running.
- **Predictions:** accepted, refused twice for the same over, locked once the over started, scored correctly after it.
- **Chat:** delivered live, abuse blocked with 422 by the word list and by AI, 429 after too many messages.
- **AI:** commentary, the innings summary, and Ask the match, which refused questions the match data can't answer.

One harmless test message ("Fast 2" and a long number) was blocked as abuse. Another 44 AI verdicts on harmless messages were all correct, so the AI is sometimes wrong, but rarely.

## Two servers
`npm run two-servers -w server` tests this with two real server processes that share one Postgres and one Redis, and 25 fans on each. Measured on one computer on 25 December, the same in three runs:

| What happens | Result |
|---|---|
| Both servers start at once on an empty database | One bowls, the other waits |
| Login, chat and predictions across both servers | A login from one works on the other. A chat message reaches all 50 fans. The same prediction sent to both gives one 201 and one 409 |
| The bowling server is stopped, as in a deploy | The other takes over at once: 1.6 s between two balls |
| The bowling server crashes | The other takes over when the lock expires: 5.3 s between two balls |
| All balls, for fans who had to switch servers too | 50 of 50 fans got every ball once and in order, the slowest live ball after 21 ms |

After a crash the pause is longer than the usual 2.5 s, because the lock has to expire first. A shorter lock could expire during a slow moment, and the servers would swap for no reason. No ball is lost either way.

## Monitoring
For local use, with the server running:
```bash
npm run monitor:up        # the first time, this downloads about 1 GB
```
- **Grafana**, http://localhost:3002: the dashboard with fans, ball delay, requests, AI calls, CPU and memory. No login needed to look.
- **Prometheus**, http://localhost:9091: the stored numbers, kept for 7 days.

The server counts in `server/src/lib/metrics.ts` and shows the numbers on a port of its own, `METRICS_PORT`. Without that variable the port doesn't exist, and the live site doesn't set it. All three ports are open to this computer only. Routes are stored as patterns such as `/api/matches/:id/chat`, and nothing about a fan is recorded.

This needs Docker Desktop. With plain Docker Engine on Linux, containers can't reach a port that is open to this computer only.
