import { MessageCircle, Target, Trophy } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

const POINTS = [
  { icon: Target, title: 'Predict every over', text: 'Call the runs right and score 10 points.' },
  { icon: Trophy, title: 'Climb the leaderboard', text: 'It updates live after each over.' },
  { icon: MessageCircle, title: 'Chat with fans', text: 'Talk about every ball as it happens.' },
]

/** Invites logged-out visitors to join. Beside the scoreboard on desktop, a small strip below it elsewhere. */
export function Welcome() {
  return (
    <section
      aria-labelledby="welcome-title"
      className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 md:flex-row md:items-center md:justify-between xl:flex-col xl:items-stretch xl:gap-6 xl:p-6"
    >
      <div>
        <h2 id="welcome-title" className="font-display text-xl leading-tight font-bold xl:text-3xl">
          Call the next over
        </h2>
        <p className="text-sm text-muted-foreground xl:mt-2 xl:text-base">Predict, chat and climb the leaderboard.</p>
      </div>

      <ul className="hidden gap-5 xl:grid">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>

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
