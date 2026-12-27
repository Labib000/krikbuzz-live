import type { ChatMessage } from '@krikbuzz/shared'
import { CircleDot, CircleQuestionMark, ClipboardList, MessageCircle, Target } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { useAuth } from '@/auth/context'
import { AskPanel } from '@/components/AskPanel'
import { BallFeed } from '@/components/BallFeed'
import { ChatPanel } from '@/components/ChatPanel'
import { Crease } from '@/components/Crease'
import { Leaderboard } from '@/components/Leaderboard'
import { MiniScore } from '@/components/MiniScore'
import { NeedsInternet } from '@/components/NeedsInternet'
import { OfflineNote } from '@/components/OfflineNote'
import { PredictPanel } from '@/components/PredictPanel'
import { Scoreboard } from '@/components/Scoreboard'
import { ScorecardPanel } from '@/components/ScorecardPanel'
import { SummaryCard } from '@/components/SummaryCard'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Welcome } from '@/components/Welcome'
import { useAsk } from '@/hooks/use-ask'
import { useMatchSocket } from '@/hooks/use-match-socket'
import { useMediaQuery } from '@/hooks/use-media-query'
import { offlineText } from '@/lib/saved-match'
import { cn } from '@/lib/utils'

export function MatchPage() {
  const { match, balls, liveBalls, leaderboard, chat, summary, newSummaryOf, loadFailed, fromSaved, status } = useMatchSocket('demo')
  const { user, loading } = useAuth()
  const isTablet = useMediaQuery('(min-width: 48rem)')
  const isDesktop = useMediaQuery('(min-width: 80rem)')
  // Kept here, so they survive a phone being turned sideways, which switches to another layout.
  const [section, setSection] = useState('live')
  const [chatText, setChatText] = useState('')
  const asking = useAsk('demo')
  // Signing up needs the server.
  const showWelcome = !user && !loading && !fromSaved
  const hasUnread = useUnread(chat, user?.id, isDesktop || section === 'chat')

  const hasNewSummary = useNewSummary(summary && summary.innings, isDesktop || section === 'scorecard')

  if (!match) return <Loading reconnecting={status === 'reconnecting' || status === 'offline'} />

  const feed = <BallFeed match={match} balls={balls} />
  const ask = fromSaved ? <NeedsInternet title="Ask the match" /> : <AskPanel ask={asking} lastBall={balls.at(-1)} isOpen={isDesktop || section === 'ask'} />
  const predict = fromSaved ? (
    <div className="flex flex-col gap-4">
      <NeedsInternet title="Predict the next over" />
      {isDesktop && ask}
    </div>
  ) : (
    <div className="flex flex-col gap-4">
      <PredictPanel matchId={match.id} balls={balls} leaderboard={leaderboard} />
      {/* Smaller screens have a tab for it. */}
      {isDesktop && ask}
      {/* On desktop it stays in view next to the long scorecard. */}
      <div className="xl:sticky xl:top-[calc(var(--header-height)+4rem)]">
        <Leaderboard rows={leaderboard} failed={loadFailed} />
      </div>
    </div>
  )
  const chatPanel = fromSaved ? (
    <NeedsInternet title="Fan chat" />
  ) : (
    <ChatPanel
      // The key starts fresh when the fan logs out or a different one logs in.
      key={user?.id}
      match={match}
      balls={balls}
      messages={chat}
      failed={loadFailed}
      text={chatText}
      setText={setChatText}
    />
  )
  const scorecard = (
    <div className="grid grid-cols-1 gap-4">
      <SummaryCard summary={summary} failed={loadFailed} />
      <ScorecardPanel match={match} balls={balls} />
    </div>
  )

  return (
    <main id="main" className="mx-auto max-w-[90rem] p-4">
      <h1 className="sr-only">
        {match.teamA} against {match.teamB}, live
      </h1>
      {/* Always present, so screen readers announce the message when it appears. */}
      <div role="status" className="sr-only">
        {status === 'reconnecting' && 'Connection lost. Reconnecting. You won’t miss a ball.'}
        {status === 'offline' && `${offlineText(balls.at(-1))} The live score comes back by itself.`}
      </div>
      {/* Here and not in the card, which can be in a hidden tab. Only says it is ready: the text would be too much. */}
      <div role="status" className="sr-only">
        {newSummaryOf && `The summary of the ${newSummaryOf} innings is ready, above the scorecard.`}
      </div>
      <MiniScore match={match} balls={balls} status={status} />
      {status === 'offline' && <OfflineNote lastBall={balls.at(-1)} />}

      <div className={cn('mb-4 grid gap-4', showWelcome && 'xl:grid-cols-[minmax(0,1fr)_22rem]')}>
        <Scoreboard match={match} balls={balls} liveBalls={liveBalls} status={status}>
          <Crease match={match} balls={balls} />
        </Scoreboard>
        {showWelcome && <Welcome />}
      </div>

      {isDesktop && (
        <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4">
          <div className="grid content-start gap-4">
            {feed}
            {scorecard}
          </div>
          {predict}
          <div className="sticky top-[calc(var(--header-height)+4rem)] self-start">{chatPanel}</div>
        </div>
      )}
      {isTablet && !isDesktop && (
        <div className="grid grid-cols-2 items-start gap-4">
          {feed}
          <SectionTabs
            // The live feed is always visible here, so it has no tab.
            active={section === 'live' ? 'predict' : section}
            onChange={setSection}
            sections={[
              { id: 'predict', label: 'Predict', icon: <Target />, content: predict },
              { id: 'chat', label: 'Chat', icon: <MessageCircle />, content: chatPanel, news: hasUnread && 'new messages' },
              { id: 'ask', label: 'Ask', icon: <CircleQuestionMark />, content: ask },
              { id: 'scorecard', label: 'Scorecard', icon: <ClipboardList />, content: scorecard, news: hasNewSummary && 'new summary' },
            ]}
          />
        </div>
      )}
      {!isTablet && (
        <SectionTabs
          atBottom
          active={section}
          onChange={setSection}
          sections={[
            { id: 'live', label: 'Live', icon: <CircleDot />, content: feed },
            { id: 'predict', label: 'Predict', icon: <Target />, content: predict },
            { id: 'chat', label: 'Chat', icon: <MessageCircle />, content: chatPanel, news: hasUnread && 'new messages' },
            { id: 'ask', label: 'Ask', icon: <CircleQuestionMark />, content: ask },
            { id: 'scorecard', label: 'Scorecard', icon: <ClipboardList />, content: scorecard, news: hasNewSummary && 'new summary' },
          ]}
        />
      )}
    </main>
  )
}

/** Has a new innings summary arrived since this fan last looked? `innings` is undefined while loading and null if there is none yet. */
function useNewSummary(innings: number | null | undefined, isOpen: boolean) {
  const [seen, setSeen] = useState<number | null>(null)
  const newest = innings ?? 0
  if (innings !== undefined && (isOpen || seen === null) && seen !== newest) setSeen(newest)
  return !isOpen && seen !== null && newest > seen
}

/** Has someone else written in the chat since this fan last looked at it? */
function useUnread(chat: ChatMessage[] | null, userId: number | undefined, isOpen: boolean) {
  /** The newest message the fan has seen. Null until the chat has loaded: old messages aren't news. */
  const [seenId, setSeenId] = useState<number | null>(null)
  const newestId = chat?.at(-1)?.id ?? 0
  // Set while drawing, not in an effect, so the dot never flashes. React draws again at once.
  if (chat && (isOpen || seenId === null) && seenId !== newestId) setSeenId(newestId)
  return !isOpen && seenId !== null && (chat ?? []).some((message) => message.id > seenId && message.userId !== userId)
}

interface Section {
  id: string
  label: string
  icon: ReactNode
  content: ReactNode
  /** What is new inside. Shows a dot on the button. */
  news?: string | false
}

interface SectionTabsProps {
  sections: Section[]
  active: string
  onChange: (id: string) => void
  atBottom?: boolean
}

/** Shows one section at a time. On phones the buttons sit at the bottom, in reach of a thumb. */
function SectionTabs({ sections, active, onChange, atBottom = false }: SectionTabsProps) {
  const tabs = useRef<HTMLDivElement>(null)

  /** On a phone the big score fills the screen, so move down to the section. "Live" goes back up to the score. */
  function scrollToSection(id: string) {
    if (!atBottom) return
    if (id === 'live') window.scrollTo({ top: 0 })
    else tabs.current?.scrollIntoView()
  }

  return (
    <Tabs ref={tabs} value={active} onValueChange={onChange} className="min-w-0 gap-4">
      <TabsList
        aria-label="Match sections"
        className={cn(
          'h-auto w-full gap-1 rounded-lg border bg-card p-1',
          atBottom && 'fixed inset-x-0 bottom-0 z-40 rounded-none border-x-0 border-b-0 pb-[max(0.25rem,env(safe-area-inset-bottom))]',
        )}
      >
        {sections.map(({ id, label, icon, news }) => (
          <TabsTrigger
            key={id}
            value={id}
            // Not in onValueChange: tapping the open tab again should scroll too.
            onClick={() => scrollToSection(id)}
            // The icon sits above its label: four labels with icons beside them don't fit on a small tablet.
            className="h-14 flex-col gap-0.5 text-xs text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-muted data-[state=active]:[&_svg]:text-primary [&_svg:not([class*=size-])]:size-5"
          >
            <span className="relative">
              {icon}
              {news && <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full border-2 border-card bg-wicket" />}
            </span>
            {label}
            {news && <span className="sr-only"> ({news})</span>}
          </TabsTrigger>
        ))}
      </TabsList>
      {sections.map(({ id, content }) => (
        // forceMount keeps hidden sections alive, so a half-typed chat message survives switching.
        // tabIndex: everything useful inside can be focused, so the section itself doesn't need a stop.
        <TabsContent
          key={id}
          value={id}
          forceMount
          tabIndex={-1}
          className={cn('data-[state=inactive]:hidden', atBottom && 'min-h-[calc(100dvh-12rem)]')}
        >
          {content}
        </TabsContent>
      ))}
    </Tabs>
  )
}

function Loading({ reconnecting }: { reconnecting: boolean }) {
  return (
    <main id="main" className="mx-auto grid max-w-[90rem] gap-4 p-4">
      <p role="status" className={reconnecting ? 'rounded-lg border bg-card p-4' : 'sr-only'}>
        {reconnecting ? 'Can’t reach the match right now. Trying again…' : 'Loading the match'}
      </p>
      <Skeleton className="h-72" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-96" />
        <Skeleton className="h-96 max-md:hidden" />
        <Skeleton className="h-96 max-xl:hidden" />
      </div>
    </main>
  )
}
