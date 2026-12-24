import { ASK_MAX_LENGTH, type AskResponse } from '@krikbuzz/shared'
import { CircleAlert, SendHorizontal } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { askMatch } from '@/lib/api'

const EXAMPLES = ['Who is the top scorer?', 'What happened in the last over?', 'Who is the best bowler?']
/** Older answers go: the match has moved on. */
const ANSWERS_KEPT = 3

interface Answered extends AskResponse {
  id: number
  question: string
}

/** Questions about the match, answered from the stored balls. */
export function AskPanel({ matchId }: { matchId: string }) {
  const [text, setText] = useState('')
  /** The question we are waiting for. */
  const [asking, setAsking] = useState<string | null>(null)
  /** Newest first. */
  const [answers, setAnswers] = useState<Answered[]>([])
  const [error, setError] = useState<string | null>(null)
  const nextId = useRef(1)
  const abort = useRef<AbortController | null>(null)

  // Leaving the page: the answer is no longer needed.
  useEffect(() => () => abort.current?.abort(), [])

  async function ask(question: string) {
    if (asking || !question) return
    const controller = new AbortController()
    abort.current = controller
    setAsking(question)
    setError(null)
    setText('')
    try {
      const reply = await askMatch(matchId, question, controller.signal)
      setAnswers((old) => [{ ...reply, id: nextId.current++, question }, ...old].slice(0, ANSWERS_KEPT))
    } catch (err) {
      if (controller.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Something went wrong')
      // Put it back, so the fan can try again, unless they already typed something new.
      setText((now) => now || question)
    }
    setAsking(null)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void ask(text.trim())
  }

  return (
    <Panel title="Ask the match" bodyClassName="grid grid-cols-1 gap-3">
      <form
        onSubmit={onSubmit}
        className="flex items-center rounded-full border border-input bg-background p-0.5 pl-3 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring"
      >
        <input
          aria-label="Your question about the match"
          aria-describedby="ask-hint"
          placeholder="Ask about this match"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setError(null)
          }}
          maxLength={ASK_MAX_LENGTH}
          autoComplete="off"
          enterKeyHint="send"
          className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground"
        />
        <Button
          type="submit"
          size="icon"
          aria-label="Ask"
          // Not `disabled`: that would throw the keyboard focus off the button while we wait.
          aria-disabled={asking !== null || !text.trim()}
          className="shrink-0 rounded-full aria-disabled:bg-muted aria-disabled:text-muted-foreground"
        >
          <SendHorizontal />
        </Button>
      </form>

      <ul aria-label="Example questions" className="flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <li key={example}>
            <Button
              type="button"
              variant="outline"
              aria-disabled={asking !== null}
              onClick={() => void ask(example)}
              className="h-11 rounded-full px-3 font-sans text-sm font-normal aria-disabled:opacity-60"
            >
              {example}
            </Button>
          </li>
        ))}
      </ul>

      <div role="alert">
        {error && (
          <p className="flex gap-1.5 text-sm font-medium text-destructive-foreground">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </div>

      {/* Always present, so screen readers read out each answer when it appears. */}
      <div role="status" className="grid gap-3">
        {asking && (
          <div className="grid gap-2 rounded-lg bg-muted p-3">
            <p className="text-sm font-semibold break-words">{asking}</p>
            <span className="sr-only">Looking it up</span>
            <Skeleton className="h-4 w-full bg-border" />
            <Skeleton className="h-4 w-2/3 bg-border" />
          </div>
        )}
        {answers.map((item) => (
          <Answer key={item.id} item={item} />
        ))}
      </div>

      <p id="ask-hint" className="text-xs text-muted-foreground">
        Answers come only from the balls bowled in this simulated match.
      </p>
    </Panel>
  )
}

function Answer({ item }: { item: Answered }) {
  // Without AI the answer already is the facts, word for word. Don't show them twice.
  const showSources = item.sources.length > 0 && item.sources.join(' ') !== item.answer
  return (
    <article className="grid gap-1.5 rounded-lg bg-muted p-3">
      <h3 className="text-sm font-semibold break-words">{item.question}</h3>
      <p className="text-sm">{item.answer}</p>
      {/* The match moves on while the answer is written, so say which moment it is about. */}
      {item.sources.length > 0 && <p className="text-xs text-muted-foreground tabular-nums">As of {item.asOf}</p>}
      {showSources && (
        <details className="text-xs text-muted-foreground">
          <summary className="flex min-h-8 w-fit cursor-pointer items-center font-medium underline underline-offset-2">Based on</summary>
          <ul className="mt-1 grid list-disc gap-1 pl-4">
            {item.sources.map((source) => (
              <li key={source}>{source}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  )
}
