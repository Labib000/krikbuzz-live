import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    // Fills the screen below the header.
    <main
      id="main"
      className="flex min-h-[calc(100svh-var(--header-height))] flex-col items-center justify-center gap-6 p-4 text-center"
    >
      <title>Page not found | Krikbuzz Live</title>
      <BrokenStumps />
      <div>
        <h1 className="font-display text-2xl font-semibold md:text-4xl">
          {/* inline-block: if it doesn't fit next to "Bowled.", the whole sentence moves to the next line. */}
          Bowled. <span className="inline-block">This page isn’t here.</span>
        </h1>
        <p className="mt-2 text-balance text-muted-foreground">The address may be wrong, but the match is still on.</p>
      </div>
      <Button asChild size="lg">
        <Link to="/">Go to the live match</Link>
      </Button>
    </main>
  )
}

/** Three stumps, one knocked over, with the bails and the ball flying off. */
function BrokenStumps() {
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true" className="h-[min(10rem,25svh)] w-auto fill-none">
      <path d="M20 128h160" strokeWidth="2" strokeLinecap="round" className="stroke-input" />
      <g strokeWidth="8" strokeLinecap="round" className="stroke-muted-foreground">
        <path d="M80 124V44" />
        <path d="M102 124V44" />
        <path d="m128 122 34-70" />
      </g>
      <g strokeWidth="5" strokeLinecap="round" className="stroke-six">
        <path d="m84 26 16-8" />
        <path d="m122 22 15 9" />
      </g>
      {/* The ball from our logo. */}
      <image href="/favicon.svg" x="34" y="103" width="24" height="24" />
    </svg>
  )
}
