import { ASK_MAX_LENGTH, type BallMessage } from '@krikbuzz/shared'
import { CircleAlert, Gauge, History, Mic, SendHorizontal, Square, Swords, Target, Trophy, Users, Zap } from 'lucide-react'
import { type FormEvent, useEffect, useLayoutEffect, useRef } from 'react'
import { AskMessage } from '@/components/AskMessage'
import { Panel } from '@/components/Panel'
import { type Suggestion, SuggestionRow } from '@/components/SuggestionRow'
import { Button } from '@/components/ui/button'
import type { Ask } from '@/hooks/use-ask'
import { canListen, useVoice } from '@/hooks/use-voice'
import { cn } from '@/lib/utils'

const IN_A_CHASE: Suggestion = { text: 'How many runs are needed?', icon: Target }
const SETTING_A_TARGET: Suggestion = { text: 'What is the run rate?', icon: Gauge }
const AFTER_AN_OVER: Suggestion = { text: 'What happened last over?', icon: History }
const ALWAYS: Suggestion[] = [
  { text: 'Who is the top scorer?', icon: Trophy },
  { text: 'Who is the best bowler?', icon: Swords },
  { text: 'Who hit the most sixes?', icon: Zap },
  { text: 'How big is the partnership?', icon: Users },
]
const ON_FIRST_VIEW = 3

/**
 * On phones: the screen minus everything else on it, so the panel reaches down to the tabs. The 25.75rem are the header,
 * the score bar, the title, the suggestions (3rem), the message bar and the tabs. Tablets get a limit, and on desktop it
 * shares a column with other panels, so it is lower. The first view has no suggestions row and gets its space.
 */
const LIST_HEIGHT = 'h-[max(10rem,calc(100dvh-25.75rem-env(safe-area-inset-bottom)))] md:max-h-[27.25rem] xl:h-72'
const FIRST_VIEW_HEIGHT = 'h-[max(13rem,calc(100dvh-22.75rem-env(safe-area-inset-bottom)))] md:max-h-[30.25rem] xl:h-[21rem]'
/** Text fades out above the suggestions instead of being cut through. The extra space keeps the last line clear of it. */
const FADE_BELOW = 'pb-7 [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]'

/** Only questions that have a good answer at this moment. */
function suggestionsFor(lastBall: BallMessage | undefined): Suggestion[] {
  const hasFinishedOver = lastBall !== undefined && (lastBall.over > 1 || lastBall.endsOver)
  const isChase = lastBall !== undefined && lastBall.score.target !== null
  return [isChase ? IN_A_CHASE : SETTING_A_TARGET, ...ALWAYS, ...(hasFinishedOver ? [AFTER_AN_OVER] : [])]
}

interface Props {
  ask: Ask
  lastBall: BallMessage | undefined
  /** False while another tab is open. */
  isOpen: boolean
}

/** A conversation about the match, answered from the stored balls. */
export function AskPanel({ ask: conversation, lastBall, isOpen }: Props) {
  const { items, text, setText, waiting, ask, retry, clear, canRead, readingId, readAloud, stopReading } = conversation
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const voice = useVoice((question) => ask(question, true))
  const isEmpty = items.length === 0

  const all = suggestionsFor(lastBall)
  const notAsked = all.filter((suggestion) => !items.some((item) => item.question === suggestion.text))
  const suggestions = notAsked.length > 0 ? notAsked : all

  /** Puts the newest question at the top. A short answer can't scroll that far, so the browser stops at the end. */
  function showNewest() {
    // Only the list's own items: the facts of an answer are a list too.
    const newest = log.current?.querySelector<HTMLElement>(':scope > ul > li:last-child')
    if (newest) log.current!.scrollTop = newest.offsetTop - 16
  }
  // Before the browser paints, so the list doesn't flicker.
  useLayoutEffect(showNewest, [items])

  // Long speech: show the newest words, not the first ones.
  useLayoutEffect(() => {
    if (voice.heard) input.current!.scrollLeft = input.current!.scrollWidth
  }, [voice.heard])

  // Nobody expects an open microphone or a voice from a tab they have left.
  useEffect(() => {
    if (isOpen) return
    voice.cancel()
    stopReading()
    // Only when the tab changes. The two functions are new on every draw, but always do the same.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  // In a hidden tab the list has no height and loses its place. Find it again when it appears.
  useEffect(() => {
    let wasHidden = log.current!.clientHeight === 0
    const observer = new ResizeObserver(() => {
      const isHidden = log.current?.clientHeight === 0
      if (wasHidden && !isHidden) showNewest()
      wasHidden = isHidden
    })
    observer.observe(log.current!)
    return () => observer.disconnect()
  }, [])

  /** For buttons that disappear when pressed: gives the keyboard a place to continue from. */
  function thenFocusLog(action: () => void) {
    if (waiting && action !== clear) return
    voice.cancel()
    action()
    log.current?.focus({ preventScroll: true })
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    // The box shows the spoken words now, so "send" means: I'm done speaking.
    if (voice.listening) return voice.stop()
    const question = text.trim()
    if (waiting || !question) return
    setText('')
    voice.cancel()
    ask(question)
  }

  function toggleMicrophone() {
    if (voice.listening) return voice.stop()
    if (waiting) return
    stopReading() // Or the microphone would hear our own voice.
    voice.start()
  }

  return (
    <Panel
      title="Ask the match"
      bodyClassName="p-0"
      aside={
        !isEmpty && (
          // The negative margins keep the title row as low as in the other panels.
          <Button variant="ghost" aria-label="Clear the conversation" onClick={() => thenFocusLog(clear)} className="-my-2 -mr-3 px-3 text-muted-foreground">
            Clear
          </Button>
        )
      }
    >
      {/* role="log" makes screen readers read out each answer. tabIndex lets the keyboard scroll it. */}
      <div
        ref={log}
        role="log"
        aria-label="Questions and answers"
        tabIndex={0}
        className={cn('relative overflow-y-auto overscroll-contain p-4 focus-visible:-outline-offset-2', isEmpty ? FIRST_VIEW_HEIGHT : cn(LIST_HEIGHT, FADE_BELOW))}
      >
        {isEmpty ? (
          <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center">
            <img src="/favicon.svg" alt="" width="48" height="48" className="size-12 [@media(max-height:42rem)]:hidden" />
            <div>
              <h3 className="font-display text-lg leading-tight font-semibold">What do you want to know?</h3>
              <p className="mt-1 text-sm text-balance text-muted-foreground">Ask about the score, the players or any over.</p>
            </div>
            <ul aria-label="Example questions" className="grid w-full max-w-sm grid-cols-1 gap-2">
              {all.slice(0, ON_FIRST_VIEW).map(({ text: question, icon: Icon }) => (
                <li key={question}>
                  <Button
                    variant="outline"
                    onClick={() => thenFocusLog(() => ask(question))}
                    className="w-full justify-start gap-3 rounded-xl px-3.5 font-sans font-normal"
                  >
                    <Icon className="text-primary" />
                    {question}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-6">
            {items.map((item) => (
              <li key={item.id}>
                <AskMessage
                  item={item}
                  onRetry={() => thenFocusLog(() => retry(item))}
                  isReading={item.id === readingId}
                  onListen={item.byVoice && item.reply && canRead ? () => (item.id === readingId ? stopReading() : readAloud(item)) : undefined}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {!isEmpty && <SuggestionRow suggestions={suggestions} disabled={waiting} onPick={(question) => thenFocusLog(() => ask(question))} />}

      <div className="border-t p-3">
        <form
          onSubmit={onSubmit}
          className="flex items-center rounded-full border border-input bg-background p-0.5 pl-3 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring"
        >
          <input
            ref={input}
            aria-label="Your question about the match"
            aria-describedby="ask-hint"
            placeholder={voice.listening ? 'Listening…' : 'Ask a question'}
            value={voice.listening ? voice.heard : text}
            readOnly={voice.listening}
            onChange={(event) => setText(event.target.value)}
            maxLength={ASK_MAX_LENGTH}
            autoComplete="off"
            enterKeyHint="send"
            className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground"
          />
          {canListen && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={voice.listening ? 'Stop listening' : 'Ask with your voice'}
              aria-disabled={waiting}
              onClick={toggleMicrophone}
              type="button"
              className={cn(
                'relative shrink-0 rounded-full aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent',
                voice.listening && 'bg-wicket text-wicket-foreground hover:bg-wicket hover:text-wicket-foreground',
              )}
            >
              {voice.listening && <span className="absolute inset-1 animate-ping rounded-full bg-wicket/40 motion-reduce:hidden" />}
              {voice.listening ? <Square className="relative fill-current" /> : <Mic className="size-5" />}
            </Button>
          )}
          <Button
            type="submit"
            size="icon"
            aria-label="Ask"
            // Not `disabled`: that would throw the keyboard focus off the button while we wait.
            aria-disabled={waiting || !(voice.listening ? voice.heard : text.trim())}
            className="shrink-0 rounded-full transition-colors aria-disabled:bg-muted aria-disabled:text-muted-foreground"
          >
            <SendHorizontal />
          </Button>
        </form>
        {/* role="status" makes screen readers read out what changes here. */}
        <p id="ask-hint" role="status" className={cn('mt-2 flex items-center gap-1 px-2 text-xs text-muted-foreground', voice.problem && 'text-destructive-foreground')}>
          {voice.problem && <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />}
          {voice.problem ?? (voice.listening ? 'Your browser’s speech service listens.' : 'Answers use only this simulated match.')}
        </p>
      </div>
    </Panel>
  )
}
