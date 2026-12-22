import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    // Fills the screen below the header, which is 3.5rem high plus a 1px border.
    <main
      id="main"
      className="flex min-h-[calc(100svh-3.5rem-1px)] flex-col items-center justify-center gap-6 p-4 text-center"
    >
      <title>Page not found | Krikbuzz Live</title>
      <BrokenStumps />
      <div>
        <h1 className="font-display text-4xl font-bold md:text-5xl">Bowled. This page isn’t here.</h1>
        <p className="mt-2 text-muted-foreground">The address may be wrong, but the match is still on.</p>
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
    <svg viewBox="0 0 200 140" aria-hidden="true" className="h-36 w-auto fill-none md:h-44">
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
      <circle cx="46" cy="112" r="11" className="fill-wicket" />
      <path d="M40 104c5 4 7 10 5 18" strokeWidth="2" className="stroke-wicket-foreground" />
    </svg>
  )
}
