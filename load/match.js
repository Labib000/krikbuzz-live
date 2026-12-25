// A match day in k6: many fans watching, some of them predicting, chatting and asking questions.
//   npm run load                      50 fans for a minute, against the server on port 4000
//   npm run load -- -e TEST=stress    one of the tests below
// k6 runs in Docker, so this computer is called host.docker.internal: add -e BASE_URL=... for another address.
// It signs up fans and writes in the chat, so only use it on a database that may get test data.
// `npm run load-test -w server` is the smaller test that every single ball arrives.
import exec from 'k6/execution'
import http from 'k6/http'
import { Counter, Rate, Trend } from 'k6/metrics'
import { WebSocket } from 'k6/websockets'

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:4000').replace(/\/$/, '')
const MATCH = `${BASE_URL}/api/matches/demo`

/** One virtual user (VU) of k6 plays this many fans. The first is active, the others only watch. */
const FANS_PER_VU = 10
const fans = (count) => Math.ceil(count / FANS_PER_VU)

/** How many fans there are over time. The usual kinds of load test, each with its own question. */
const TESTS = {
  // Does the test itself work?
  smoke: [{ duration: '1s', target: fans(10) }, { duration: '19s', target: fans(10) }],
  // Is a normal day fine?
  average: [{ duration: '5s', target: fans(50) }, { duration: '55s', target: fans(50) }],
  // Is it still fine far above normal?
  stress: [{ duration: '40s', target: fans(1000) }, { duration: '80s', target: fans(1000) }],
  // Everybody comes at once, for example after a wicket.
  spike: [{ duration: '5s', target: fans(1000) }, { duration: '55s', target: fans(1000) }],
  // More and more fans until a limit below is broken: where does it break?
  breakpoint: [{ duration: '180s', target: fans(5000) }],
  // Does anything get worse over time, such as memory?
  soak: [{ duration: '10s', target: fans(200) }, { duration: '590s', target: fans(200) }],
}
const test = __ENV.TEST || 'average'
const stages = TESTS[test]
if (!stages) throw new Error(`TEST must be one of: ${Object.keys(TESTS).join(', ')}`)
const totalMs = stages.reduce((sum, stage) => sum + parseInt(stage.duration) * 1000, 0)

const ballDelay = new Trend('ball_delay', true)
const ballsMissing = new Counter('balls_missing')
const connectionsLost = new Counter('connections_lost')
const unexpectedErrors = new Rate('unexpected_errors')

/** The limits, fixed before the test. The breakpoint test stops at the first one that breaks. */
const limit = (threshold) => [{ threshold, abortOnFail: test === 'breakpoint', delayAbortEval: '10s' }]
export const options = {
  scenarios: { match: { executor: 'ramping-vus', startVUs: 0, stages, gracefulStop: '10s' } },
  thresholds: {
    ball_delay: limit('p(99)<1000'),
    balls_missing: limit('count==0'),
    unexpected_errors: limit('rate<0.01'),
    http_req_duration: limit('p(95)<500'),
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
}

export default async function () {
  const msLeft = exec.scenario.startTime + totalMs - Date.now()
  if (msLeft < 2000) return
  const endsAt = Date.now() + msLeft
  const token = await signUp()
  for (let i = 0; i < FANS_PER_VU; i++) void watch(endsAt, i === 0 ? token : null)
  if (token) startChatting(endsAt, token)
}

/** Opens the match like the page does: first the REST calls, then the WebSocket until the test ends. */
async function watch(endsAt, token) {
  const match = await request('GET', MATCH)
  if (!match) return
  let lastSeq = Math.max(0, match.json('lastSeq') - 20)
  connect()

  function connect() {
    let openedAt = Infinity
    const socket = new WebSocket(`${BASE_URL.replace(/^http/, 'ws')}/ws?matchId=demo&since=${lastSeq}`)
    const timer = setTimeout(() => socket.close(), Math.max(0, endsAt - Date.now()))
    socket.onopen = () => {
      openedAt = Date.now()
      for (const part of ['leaderboard', 'chat', 'summaries']) void request('GET', `${MATCH}/${part}`)
    }
    socket.onmessage = ({ data }) => {
      const ball = JSON.parse(data)
      if (ball.type !== 'ball') return
      ballsMissing.add(Math.abs(ball.seq - lastSeq - 1))
      lastSeq = ball.seq
      const bowledAt = Date.parse(ball.ts)
      // Replayed balls are old on purpose.
      if (bowledAt < openedAt) return
      ballDelay.add(Date.now() - bowledAt)
      if (token && ball.endsOver) void predict(token, ball)
    }
    socket.onerror = () => {}
    socket.onclose = () => {
      clearTimeout(timer)
      if (Date.now() > endsAt - 500) return
      // Like the page: come back after a moment and ask for the missed balls.
      connectionsLost.add(1)
      setTimeout(connect, 500 + Math.random() * 1000)
    }
  }
}

/** After an over, all active fans predict the next one at the same moment. */
async function predict(token, { innings, over, score }) {
  const isLastOver = over === 20 || score.wickets === 10 || (score.target !== null && score.runs >= score.target)
  const next = isLastOver ? { innings: innings + 1, over: 1 } : { innings, over: over + 1 }
  const bucket = ['0-5', '6-10', '11+'][Math.floor(Math.random() * 3)]
  await request('POST', `${MATCH}/predictions`, { ...next, bucket }, token)
  await request('GET', `${MATCH}/predictions/me`, null, token)
}

/** A message about every 30 s, and every fifth active fan also asks a question. */
function startChatting(endsAt, token) {
  function chat() {
    if (Date.now() > endsAt - 3000) return
    void request('POST', `${MATCH}/chat`, { text: `What a match! ${exec.vu.idInTest}` }, token)
    if (exec.vu.idInTest % 5 === 0) void request('POST', `${MATCH}/ask`, { question: 'Who is the top scorer?' }, token)
    setTimeout(chat, 20000 + Math.random() * 20000)
  }
  setTimeout(chat, Math.random() * 20000)
}

async function signUp() {
  const email = `k6-${Date.now()}-${exec.vu.idInTest}@example.com`
  const reply = await request('POST', `${BASE_URL}/api/auth/signup`, { email, password: 'load-test-1', name: `Fan ${exec.vu.idInTest}` })
  return reply && reply.json('token')
}

/** 409, 422 and 429 are refusals the server is supposed to give, so they aren't errors. */
const EXPECTED = [200, 201, 409, 422, 429]
/** Not http.get(): that blocks all fans of this VU while it waits. Returns null if it failed. */
async function request(method, url, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const reply = await http.asyncRequest(method, url, body && JSON.stringify(body), { headers, tags: { name: url.replace(BASE_URL, '') } })
  const failed = !EXPECTED.includes(reply.status)
  unexpectedErrors.add(failed)
  return failed ? null : reply
}
