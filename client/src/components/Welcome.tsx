import { Link } from 'react-router'
import { Benefits } from '@/components/Benefits'
import { Button } from '@/components/ui/button'

/** Invites logged-out visitors to join. Beside the scoreboard on desktop, a small strip below it elsewhere. */
export function Welcome() {
  return (
    <section
      aria-labelledby="welcome-title"
      className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 md:flex-row md:items-center md:justify-between xl:flex-col xl:items-stretch xl:gap-6 xl:p-6"
    >
      <div>
        <h2 id="welcome-title" className="font-display text-lg leading-snug font-semibold xl:text-2xl">
          Call the next over
        </h2>
        <p className="text-sm text-muted-foreground xl:mt-2 xl:text-base">Predict, chat and climb the leaderboard.</p>
      </div>

      <Benefits className="hidden xl:grid" />

      <div className="flex shrink-0 gap-2 xl:mt-auto">
        <Button asChild className="flex-1">
          <Link to="/signup">Sign up</Link>
        </Button>
        <Button asChild variant="outline" className="flex-1">
          <Link to="/login">Log in</Link>
        </Button>
      </div>
    </section>
  )
}
