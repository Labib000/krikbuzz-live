import type { BallMessage, Wicket as WicketInfo } from '@krikbuzz/shared'
import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useEffectEvent, useState } from 'react'
import { cn } from '@/lib/utils'

/** A ball comes every 2.5 s, so this leaves half a second to read the new score. */
const SECONDS = 2

/** Biggest first. */
const KINDS = ['wicket', 'six', 'four'] as const
type Kind = (typeof KINDS)[number]

function kindOf(ball: BallMessage): Kind | null {
  if (ball.wicket) return 'wicket'
  if (ball.batRuns === 6) return 'six'
  if (ball.batRuns === 4) return 'four'
  return null
}

interface Moment {
  ball: BallMessage
  kind: Kind
}

/** The biggest moment among these balls. If two are equally big, the newer one. */
function biggestMoment(balls: BallMessage[]): Moment | null {
  for (const kind of KINDS) {
    const ball = balls.findLast((ball) => kindOf(ball) === kind)
    if (ball) return { ball, kind }
  }
  return null
}

/**
 * A short show over the scoreboard for a four, six or wicket that was just bowled.
 * Balls can come close together, after a slow connection or when the admin bowls extra ones. A running show then
 * goes on, unless something at least as big happens: a wicket ends a six at once, a normal ball doesn't.
 * It is only decoration, so screen readers don't see it: ScoreAnnouncer speaks instead.
 */
export function Celebration({ balls }: { balls: BallMessage[] }) {
  const reducedMotion = useReducedMotion()
  const [seen, setSeen] = useState(balls)
  const [moment, setMoment] = useState<Moment | null>(null)
  // Set while drawing, not in an effect, so the new score never flashes before the show. React draws again at once.
  if (balls !== seen) {
    setSeen(balls)
    const next = biggestMoment(balls)
    if (next && (!moment || KINDS.indexOf(next.kind) <= KINDS.indexOf(moment.kind))) setMoment(next)
  }
  if (!moment) return null
  // The key starts a new show for each ball.
  return <Show key={moment.ball.seq} {...moment} still={reducedMotion ?? false} onEnd={() => setMoment(null)} />
}

function Show({ ball: { wicket }, kind, still, onEnd }: Moment & { still: boolean; onEnd: () => void }) {
  // In a hidden tab nobody is looking, and the show must not wait there for them.
  const [visible] = useState(() => !document.hidden)
  const end = useEffectEvent(onEnd)

  useEffect(() => {
    const timer = setTimeout(end, SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [])

  if (!visible || still) return null
  return (
    <m.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden font-display leading-none font-bold"
      // Stays, then fades away in the last part.
      animate={{ opacity: [1, 1, 0] }}
      transition={{ duration: SECONDS, times: [0, 0.85, 1], ease: 'linear' }}
    >
      {kind === 'six' && <Six />}
      {kind === 'four' && <Four />}
      {kind === 'wicket' && wicket && <Wicket wicket={wicket} />}
    </m.div>
  )
}

/** The flight of a six, in % of the board: from the bottom left, over the crowd, and out at the top right. */
const FLIGHT = { from: { x: -4, y: 92 }, to: { x: 106, y: 10 } }
const FLIGHT_TIME = { delay: 0.1, duration: 1.5 }
/** Fast at first, then slower and slower, like a ball going up. */
const slowDown = (t: number) => 1 - (1 - t) ** 2

/** The board turns gold from the point where the bat hits the ball, and the ball sails out over the crowd. */
function Six() {
  const { from, to } = FLIGHT
  return (
    <m.div
      className="absolute inset-0 bg-six text-six-foreground"
      initial={{ clipPath: 'circle(0% at 8% 100%)' }}
      animate={{ clipPath: 'circle(150% at 8% 100%)' }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      {/* Rays of light, turning slowly. Twice as wide as the board, so its corners stay covered. */}
      <m.div
        className="absolute top-1/2 left-1/2 aspect-square w-[200%] bg-[repeating-conic-gradient(rgb(255_255_255/0.28)_0_10deg,transparent_10deg_20deg)]"
        style={{ x: '-50%', y: '-50%' }}
        animate={{ rotate: 20 }}
        transition={{ duration: SECONDS, ease: 'linear' }}
      />
      {/* The trail is the same curve as the flight. It is uncovered from left to right, at the speed of the ball. */}
      <m.svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        initial={{ clipPath: `inset(0 ${100 - from.x}% 0 0)` }}
        animate={{ clipPath: `inset(0 ${100 - to.x}% 0 0)` }}
        transition={{ ...FLIGHT_TIME, ease: 'linear' }}
      >
        <path
          d={`M${from.x} ${from.y}Q${(from.x + to.x) / 2} ${to.y} ${to.x} ${to.y}`}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.55"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="0.1 15"
          vectorEffect="non-scaling-stroke"
        />
      </m.svg>
      <Crowd />
      <div className="absolute inset-x-0 top-0 bottom-14 grid place-items-center">
        <m.span
          className="text-[min(39cqw,15rem)]"
          style={{ skewX: -12 }}
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.08, type: 'spring', duration: 0.8, bounce: 0.45 }}
        >
          SIX!
        </m.span>
      </div>
      {/* Sideways at an even speed, upwards slower and slower: together that makes the curve. */}
      <m.div
        className="absolute inset-0"
        initial={{ x: `${from.x}%` }}
        animate={{ x: `${to.x}%` }}
        transition={{ ...FLIGHT_TIME, ease: 'linear' }}
      >
        <m.div
          className="absolute inset-0"
          initial={{ y: `${from.y}%` }}
          animate={{ y: `${to.y}%` }}
          transition={{ ...FLIGHT_TIME, ease: slowDown }}
        >
          {/* It grows, because it comes towards you. */}
          <m.div
            className="absolute"
            style={{ x: '-50%', y: '-50%' }}
            initial={{ scale: 0.7, rotate: 0 }}
            animate={{ scale: 2, rotate: 400 }}
            transition={{ ...FLIGHT_TIME, ease: 'linear' }}
          >
            <Ball />
          </m.div>
        </m.div>
      </m.div>
    </m.div>
  )
}

/** Enough fans for the widest board. A narrow one simply shows fewer of them. */
const FANS = Array.from({ length: 48 }, (_, i) => i)

/** Fans along the bottom, jumping with their arms up. */
function Crowd() {
  return (
    <div className="absolute inset-x-0 bottom-0 flex h-4 justify-center bg-six-foreground">
      {FANS.map((i) => (
        <m.svg
          key={i}
          viewBox="0 0 28 60"
          className="absolute bottom-0 h-15 w-7 fill-current stroke-current"
          style={{ left: `calc(50% + ${(i - FANS.length / 2) * 1.5}rem)` }}
          // Not everyone jumps at the same time or equally high.
          animate={{ y: [6, -4 - (i % 3) * 5, 6, -2 - (i % 4) * 3, 6] }}
          transition={{ duration: 1.6, delay: (i % 5) * 0.08, ease: 'easeInOut' }}
          initial={{ y: 6 }}
        >
          <circle cx="14" cy="22" r="6" stroke="none" />
          <path d="M6 60V40Q6 31 14 31Q22 31 22 40V60Z" stroke="none" />
          <path d="M8 38L3 14M20 38L25 14" strokeWidth="4" strokeLinecap="round" />
        </m.svg>
      ))}
    </div>
  )
}

/** The way of a four, in % of the board's width. At "rope" the ball touches the edge of the field. */
const ROLL = { from: -8, rope: 81, to: 110, delay: 0.15, duration: 1.35 }
/** What part of its way the ball has done when it gets to x. */
const partOfRoll = (x: number) => (x - ROLL.from) / (ROLL.to - ROLL.from)
/** The moment it gets there, in seconds. It rolls at an even speed. */
const timeAt = (x: number) => ROLL.delay + partOfRoll(x) * ROLL.duration

/** Lines of wind: how far down they are, and how long. All in % of the board. */
const WIND = [
  { top: 9, width: 34 },
  { top: 19, width: 18 },
  { top: 30, width: 46 },
  { top: 58, width: 24 },
  { top: 68, width: 40 },
  { top: 77, width: 16 },
]
/** Where the ball kicks up some grass. */
const GRASS = [4, 11, 19, 26, 34, 41, 49, 57, 64, 71, 78]

/** Grass sweeps across the board. The ball races over it, bumps into the rope and hops out of the field. */
function Four() {
  return (
    <m.div
      className="absolute inset-0 bg-four text-four-foreground"
      // The corners of the green area: it comes in from the left with a slanted edge, and leaves to the right.
      animate={{
        clipPath: [
          'polygon(-25% 0%, -5% 0%, -25% 100%, -45% 100%)',
          'polygon(-25% 0%, 125% 0%, 105% 100%, -45% 100%)',
          'polygon(-25% 0%, 125% 0%, 105% 100%, -45% 100%)',
          'polygon(125% 0%, 125% 0%, 105% 100%, 105% 100%)',
        ],
      }}
      transition={{ duration: SECONDS, times: [0, 0.18, 0.82, 1], ease: ['easeOut', 'linear', 'easeIn'] }}
    >
      {/* Mown stripes that get wider towards you, and light from the top. */}
      <div className="absolute inset-0 bg-[repeating-conic-gradient(at_50%_-25%,color-mix(in_srgb,var(--primary-foreground)_16%,transparent)_0_4deg,transparent_4deg_8deg)]" />
      <div className="absolute inset-0 bg-[radial-gradient(90%_70%_at_50%_0%,rgb(255_255_255/0.35),transparent)]" />
      {WIND.map(({ top, width }, i) => (
        <m.div
          key={top}
          className="absolute inset-x-0"
          style={{ top: `${top}%` }}
          initial={{ x: '-60%' }}
          animate={{ x: '110%' }}
          transition={{ duration: 0.6, delay: 0.15 + (i % 3) * 0.12, repeat: 1, ease: 'linear' }}
        >
          <span className="block h-1 rounded-full bg-linear-to-l from-white/70 to-transparent" style={{ width: `${width}%` }} />
        </m.div>
      ))}
      <Rope />
      <div className="absolute inset-x-0 top-0 bottom-[14%] grid place-items-center">
        {/* Two faint copies hurry after the word, which makes it look fast. */}
        {[
          { opacity: 0.12, delay: 0.16 },
          { opacity: 0.25, delay: 0.1 },
          { opacity: 1, delay: 0.04 },
        ].map(({ opacity, delay }) => (
          <m.span
            key={delay}
            className="col-start-1 row-start-1 text-[min(27cqw,15rem)]"
            style={{ skewX: -12, opacity }}
            initial={{ x: '-130%' }}
            animate={{ x: 0 }}
            transition={{ delay, type: 'spring', duration: 0.7, bounce: 0.3 }}
          >
            FOUR!
          </m.span>
        ))}
      </div>
      {GRASS.map((x, i) => (
        <m.svg
          key={x}
          viewBox="0 0 24 20"
          className="absolute bottom-[8%] w-6 fill-none stroke-current @3xl:w-9"
          style={{ left: `${x}%` }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: [0, -14 - (i % 3) * 8, 6], opacity: [0, 0.8, 0], rotate: [0, (i % 2 ? 1 : -1) * 40] }}
          transition={{ delay: timeAt(x), duration: 0.5, ease: 'easeOut' }}
        >
          <path d="M5 18Q5 9 1 5M12 18V2M18 18Q18 10 23 7" strokeWidth="2.5" strokeLinecap="round" />
        </m.svg>
      ))}
      <m.div
        className="absolute inset-0"
        initial={{ x: `${ROLL.from}%` }}
        animate={{ x: `${ROLL.to}%` }}
        transition={{ delay: ROLL.delay, duration: ROLL.duration, ease: 'linear' }}
      >
        <m.div
          className="absolute bottom-[8%] left-0"
          // Flat on the grass, then a hop when it hits the rope.
          animate={{ y: [0, 0, -44, -30] }}
          transition={{ delay: ROLL.delay, duration: ROLL.duration, times: [0, partOfRoll(ROLL.rope), 0.94, 1], ease: ['linear', 'easeOut', 'easeIn'] }}
        >
          <span className="absolute top-1/2 right-1/2 h-1.5 w-[45cqw] -translate-y-1/2 rounded-full bg-linear-to-l from-white to-transparent" />
          <m.div
            className="relative"
            animate={{ rotate: 1080 }}
            transition={{ delay: ROLL.delay, duration: ROLL.duration, ease: 'linear' }}
          >
            <Ball className="size-9 @3xl:size-13" />
          </m.div>
        </m.div>
      </m.div>
    </m.div>
  )
}

/**
 * The edge of the field: a twisted rope down the right side, with darker grass outside it.
 * We look from inside the field, so it bends outwards, like ")". Bent the other way, the ball would seem to come in.
 */
function Rope() {
  const curve = 'M93 -4Q103 62 80 104'
  return (
    <m.svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible fill-none"
      // The ball pushes it a little, and it swings back.
      animate={{ x: [0, 14, -5, 0] }}
      transition={{ delay: timeAt(ROLL.rope), duration: 0.45, ease: 'easeOut' }}
    >
      <path d={`${curve}H110V-4Z`} className="fill-current" fillOpacity="0.45" />
      <path d={curve} stroke="currentColor" strokeWidth="15" vectorEffect="non-scaling-stroke" />
      <path d={curve} stroke="#fff" strokeWidth="11" vectorEffect="non-scaling-stroke" />
      <path d={curve} stroke="currentColor" strokeOpacity="0.35" strokeWidth="11" strokeDasharray="3 9" vectorEffect="non-scaling-stroke" />
    </m.svg>
  )
}

/** Seconds until the ball reaches the stumps. Everything else in the scene waits for it. */
const HIT = 0.25
/** Bits of wood: where each one flies to, seen from where the ball hits. */
const SPLINTERS = [
  [-46, -34],
  [-30, -62],
  [-8, -78],
  [22, -70],
  [48, -52],
  [62, -18],
  [-52, 4],
  [40, 14],
] as const
/** A star with 12 points, like the bang in a comic. */
const BANG = Array.from({ length: 24 }, (_, i) => {
  const angle = (Math.PI * i) / 12
  const reach = i % 2 === 0 ? 74 : 50
  return `${60 + Math.cos(angle) * reach},${60 + Math.sin(angle) * reach}`
}).join(' ')

/** The ball smashes the stumps: a bang, a shaking ground, and wood flying everywhere. */
function Wicket({ wicket }: { wicket: WicketInfo }) {
  return (
    <div className="absolute inset-0 bg-wicket text-wicket-foreground">
      <div className="absolute inset-0 bg-[radial-gradient(80%_70%_at_50%_30%,rgb(255_255_255/0.2),transparent)]" />
      <m.div
        className="absolute inset-0"
        animate={{ x: [0, -12, 9, -6, 3, 0], y: [0, 6, -5, 3, -1, 0] }}
        transition={{ delay: HIT, duration: 0.45, ease: 'easeOut' }}
      >
        {/* The pitch, with its white line. Wider than the board, so the shaking never shows its ends. */}
        <div className="absolute -inset-x-6 -bottom-6 top-[82%] border-t-4 border-white/70 bg-black/25" />
        <Stumps />
        <div className="absolute inset-x-0 top-0 bottom-[46%] flex flex-col items-center justify-center gap-3 @3xl:right-[34%] @3xl:bottom-[14%] @3xl:gap-5">
          <m.span
            className="text-[min(18.5cqw,12rem)] drop-shadow-[0_0.06em_0_rgb(0_0_0/0.35)] @3xl:text-[min(12.5cqw,12rem)]"
            style={{ skewX: -12 }}
            initial={{ scale: 0.3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: HIT, type: 'spring', duration: 0.7, bounce: 0.35 }}
          >
            WICKET!
          </m.span>
          <m.span
            className="max-w-[90%] rounded-full bg-black/30 px-4 py-2 text-center text-base leading-tight font-semibold @3xl:px-6 @3xl:text-2xl"
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: HIT + 0.25, duration: 0.3, ease: 'easeOut' }}
          >
            {wicket.player}, {wicket.kind}
          </m.span>
        </div>
      </m.div>
    </div>
  )
}

function Stumps() {
  const wood = 'fill-[#ffe3b0] stroke-[#5a1a10]'
  return (
    <svg
      viewBox="0 0 120 120"
      strokeWidth="1.5"
      className="absolute bottom-[12%] left-1/2 h-[36%] -translate-x-1/2 overflow-visible @3xl:right-[8%] @3xl:left-auto @3xl:h-[56%] @3xl:translate-x-0"
    >
      <m.polygon
        points={BANG}
        className="fill-six"
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ delay: HIT, type: 'spring', duration: 0.5, bounce: 0.4 }}
      />
      {/* Two rings race away from the bang. */}
      {[0, 0.12].map((later) => (
        <m.circle
          key={later}
          cx="60"
          cy="60"
          r="60"
          className="fill-none stroke-white"
          initial={{ scale: 0, opacity: 0.8 }}
          animate={{ scale: 3.4, opacity: 0 }}
          transition={{ delay: HIT + later, duration: 0.8, ease: 'easeOut' }}
        />
      ))}
      {/* The outer stumps fall over from their feet. */}
      {[
        { x: 30, tilt: -26 },
        { x: 80, tilt: 32 },
      ].map(({ x, tilt }) => (
        <m.g
          key={x}
          style={{ originX: 0.5, originY: 1 }}
          animate={{ rotate: tilt }}
          transition={{ delay: HIT, type: 'spring', duration: 0.8, bounce: 0.4 }}
        >
          <Stump x={x} className={wood} />
        </m.g>
      ))}
      {/* The middle one is knocked out of the ground and turns over in the air. */}
      <m.g
        style={{ originX: 0.5, originY: 0.5 }}
        animate={{ x: [0, 18, 30], y: [0, -46, -30], rotate: [0, 130, 215] }}
        transition={{ delay: HIT, duration: 1.2, ease: 'easeOut' }}
      >
        <Stump x={55} className={wood} />
      </m.g>
      {[
        { x: 34, fly: { x: -40, y: -34, rotate: -300 } },
        { x: 60, fly: { x: 52, y: -40, rotate: 340 } },
      ].map(({ x, fly }) => (
        <m.rect
          key={x}
          x={x}
          y="17"
          width="26"
          height="6"
          rx="3"
          className={wood}
          animate={fly}
          transition={{ delay: HIT, duration: 1.1, ease: 'easeOut' }}
        />
      ))}
      {SPLINTERS.map(([x, y], i) => (
        <m.path
          key={x}
          d="M36 62L44 65L37 68Z"
          className={wood}
          strokeWidth="1"
          initial={{ opacity: 0 }}
          // Starts at 0, or it would show before the ball has hit.
          animate={{ x, y, rotate: (i % 2 ? 1 : -1) * 260, opacity: [0, 1, 1, 0] }}
          transition={{ delay: HIT, duration: 0.8, ease: 'easeOut', opacity: { delay: HIT, duration: 0.8, times: [0, 0.05, 0.6, 1] } }}
        />
      ))}
      <m.g
        initial={{ x: -460, y: 66 }}
        // Hits the first stump, then drops back to the ground.
        animate={{ x: [-460, 18, -22], y: [66, 66, 108] }}
        transition={{ duration: 1, times: [0, HIT, 1], ease: ['linear', 'easeIn'] }}
      >
        <m.rect
          x="-110"
          y="-2.5"
          width="102"
          height="5"
          rx="2.5"
          className="fill-white/60 stroke-none"
          animate={{ opacity: 0 }}
          transition={{ delay: HIT, duration: 0.1 }}
        />
        {/* A white edge, or the red ball would disappear on the red background. */}
        <circle r="12.5" className="fill-white stroke-none" />
        <image href="/favicon.svg" x="-11" y="-11" width="22" height="22" />
      </m.g>
    </svg>
  )
}

function Stump({ x, className }: { x: number; className: string }) {
  return (
    <>
      <rect x={x} y="24" width="10" height="96" rx="3" className={className} />
      {/* The shaded side, and the two grooves near the top. */}
      <path d={`M${x + 7.5} 27V117`} stroke="#d99a55" strokeWidth="2.5" strokeLinecap="round" />
      <path d={`M${x} 36H${x + 10}M${x} 41H${x + 10}`} stroke="#5a1a10" strokeWidth="1" />
    </>
  )
}

function Ball({ className }: { className?: string }) {
  return (
    <img
      src="/favicon.svg"
      alt=""
      className={cn('size-7 rounded-full border-2 border-wicket-foreground bg-wicket-foreground @3xl:size-10', className)}
    />
  )
}
