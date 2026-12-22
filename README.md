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
| `npm test` | server tests (vitest + supertest); needs `infra:up`, uses its own `krikbuzz_test` database |
| `npm run typecheck` | type-check all packages |
| `npm run db:generate` | generate a migration from `server/src/db/schema.ts` |
| `npm run db:migrate` | apply migrations by hand (the server also applies them at startup) |
# krikbuzz-live
