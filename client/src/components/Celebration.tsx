import type { BallMessage } from '@krikbuzz/shared'
import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useState } from 'react'

const SECONDS = 1.2

type Kind = 'six' | 'four' | 'wicket'

function celebrationFor(ball: BallMessage | null): Kind | null {
  if (ball?.wicket) return 'wicket'
  if (ball?.batRuns === 6) return 'six'
  if (ball?.batRuns === 4) return 'four'
  return null
}

/**
 * A short show over the scoreboard for a four, six or wicket that was just bowled.
 * It is only decoration, so screen readers don't see it: ScoreAnnouncer speaks instead.
 */
export function Celebration({ ball }: { ball: BallMessage | null }) {
  const reducedMotion = useReducedMotion()
  const kind = celebrationFor(ball)
  if (!ball || !kind || reducedMotion) return null
  // The key starts a new show for each ball. When the next ball comes, the old show is removed at once.
  return <Show key={ball.seq} kind={kind} />
}

function Show({ kind }: { kind: Kind }) {
  // In a hidden tab nobody is looking, and the show must not wait there for them.
  const [visible, setVisible] = useState(() => !document.hidden)

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [])

  if (!visible) return null
  return (
    <m.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden font-display leading-none font-bold"
      // Stays, then fades away in the last part.
      animate={{ opacity: [1, 1, 0] }}
      transition={{ duration: SECONDS, times: [0, 0.82, 1] }}
    >
      {kind === 'six' && <Six />}
      {kind === 'four' && <Four />}
      {kind === 'wicket' && <Wicket />}
    </m.div>
  )
}

/** The ground goes dark, the floodlights come on one by one, and the ball sails out between them. */
function Six() {
  const lamps = Array.from({ length: 14 }, (_, i) => i)
  return (
    <div className="absolute inset-0 grid place-items-center bg-background/95">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full fill-foreground">
        {['4,0 -30,100 30,100', '50,0 18,100 82,100', '96,0 70,100 130,100'].map((points, i) => (
          <m.polygon
            key={points}
            points={points}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.16 }}
            transition={{ delay: 0.1 + i * 0.08, duration: 0.12 }}
          />
        ))}
      </svg>
      <div className="absolute inset-x-3 top-3 flex justify-between">
        {lamps.map((i) => (
          <m.span
            key={i}
            className="size-3 rounded-full bg-foreground ring-4 ring-six/50 @3xl:size-5"
            initial={{ opacity: 0.1, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.02, duration: 0.1 }}
          />
        ))}
      </div>
      <m.span
        className="relative text-[min(50cqw,15rem)] text-six"
        initial={{ y: '60%', scale: 0.4, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.5, bounce: 0.35 }}
      >
        SIX!
      </m.span>
      {/* Sideways at an even speed, upwards ever slower: together that makes the curve of a big hit. */}
      <m.div className="absolute inset-0" initial={{ x: '-45%' }} animate={{ x: '55%' }} transition={{ duration: 0.8, ease: 'linear' }}>
        <m.div className="absolute inset-0" initial={{ y: '50%' }} animate={{ y: '-60%' }} transition={{ duration: 0.8, ease: 'easeOut' }}>
          <Ball className="absolute top-1/2 left-1/2" />
        </m.div>
      </m.div>
      {/* One flash as the lights come on. */}
      <m.div className="absolute inset-0 bg-foreground" initial={{ opacity: 0.8 }} animate={{ opacity: 0 }} transition={{ duration: 0.3 }} />
    </div>
  )
}

/** A green band sweeps across the board, chasing the ball along the grass to the rope. */
function Four() {
  return (
    <>
      <m.div
        className="absolute inset-y-0 -inset-x-1/4 grid place-items-center overflow-hidden bg-four text-four-foreground"
        style={{ skewX: -12 }} // Here and not as a class, because Motion writes the whole transform itself.
        animate={{ x: ['-110%', '0%', '0%', '110%'] }}
        transition={{ duration: SECONDS, times: [0, 0.2, 0.8, 1], ease: ['easeOut', 'linear', 'easeIn'] }}
      >
        {/* Stripes, like mown grass. */}
        <div className="absolute inset-0 grid grid-cols-10">
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="bg-four-foreground/10" style={{ gridColumn: n * 2 }} />
          ))}
        </div>
        <m.span
          className="relative text-[min(38cqw,15rem)]"
          animate={{ x: ['-60%', '-4%', '4%'] }}
          transition={{ duration: SECONDS * 0.8, times: [0, 0.3, 1], ease: ['easeOut', 'linear'] }}
        >
          FOUR!
        </m.span>
      </m.div>
      <m.div
        className="absolute inset-x-0 bottom-[10%] flex items-center justify-end gap-2"
        initial={{ x: '-100%' }}
        animate={{ x: '110%' }}
        transition={{ duration: 0.8, delay: 0.1, ease: 'linear' }}
      >
        <span className="h-1 w-2/3 rounded-full bg-four-foreground/50" />
        <Ball />
      </m.div>
    </>
  )
}

/** The ball comes in from the left, the stumps fall over and the bails fly off. */
function Wicket() {
  const hit = 0.18 // Seconds until the ball reaches the stumps.
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-wicket text-wicket-foreground @3xl:flex-row @3xl:gap-16">
      <m.span
        className="text-[min(29cqw,13rem)] @3xl:text-[min(19cqw,13rem)]"
        initial={{ scale: 1.25, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: hit, duration: 0.16, ease: 'easeOut' }}
      >
        WICKET!
      </m.span>
      <svg viewBox="0 0 120 120" className="h-2/5 max-h-52 overflow-visible fill-current @3xl:h-3/5">
        {[
          { x: 32, tilt: -24 },
          { x: 56, tilt: 14 },
          { x: 80, tilt: 34 },
        ].map(({ x, tilt }) => (
          <m.rect
            key={x}
            x={x}
            y="24"
            width="8"
            height="96"
            rx="3"
            style={{ originX: 0.5, originY: 1 }} // Falls over from its foot.
            animate={{ rotate: tilt }}
            transition={{ delay: hit, type: 'spring', duration: 0.5, bounce: 0.4 }}
          />
        ))}
        {[
          { x: 35, fly: { x: -34, y: -40, rotate: -260 } },
          { x: 61, fly: { x: 46, y: -52, rotate: 320 } },
        ].map(({ x, fly }) => (
          <m.rect
            key={x}
            x={x}
            y="17"
            width="24"
            height="6"
            rx="3"
            className="fill-six"
            animate={fly}
            transition={{ delay: hit, duration: 0.7, ease: 'easeOut' }}
          />
        ))}
        <m.circle
          r="9"
          className="fill-wicket stroke-current"
          strokeWidth="3"
          initial={{ cx: -400, cy: 70 }}
          // Hits the first stump, then drops back to the ground.
          animate={{ cx: [-400, 22, -14], cy: [70, 70, 110] }}
          transition={{ duration: 0.6, times: [0, hit / 0.6, 1], ease: ['linear', 'easeIn'] }}
        />
      </svg>
    </div>
  )
}

function Ball({ className }: { className?: string }) {
  return (
    <span className={className}>
      <span className="block size-6 rounded-full border-2 border-wicket-foreground bg-wicket @3xl:size-9" />
    </span>
  )
}
