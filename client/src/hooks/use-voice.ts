import { ASK_MAX_LENGTH } from '@krikbuzz/shared'
import { useEffect, useRef, useState } from 'react'

/** The parts of the browser's speech recognition that we use. TypeScript doesn't know it, because not every browser has it. */
interface Recognition {
  lang: string
  interimResults: boolean
  onstart: (() => void) | null
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionClass = new () => Recognition

const browser = window as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
const BrowserRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition

/** Firefox can't listen, so it gets no microphone button. Brave says it can, and then answers with the error `network`. */
export const canListen = BrowserRecognition !== undefined

/** Browsers don't always tell us when they are done, so we stop waiting ourselves. */
const FOR_PERMISSION_MS = 30_000
const FOR_FIRST_WORD_MS = 10_000
const FOR_NEXT_WORD_MS = 4_000
const AFTER_STOP_MS = 2_000

/** Short, so they fit in one line on a small phone. */
const NOTHING_HEARD = 'I didn’t hear anything. Try again.'
const PROBLEMS: Record<string, string> = {
  'no-speech': NOTHING_HEARD,
  'not-allowed': 'Microphone blocked. Allow it, or type.',
  'service-not-allowed': 'Microphone blocked. Allow it, or type.',
  'audio-capture': 'No microphone found. Please type.',
  network: 'No speech service. Try Chrome.', // Brave, for example, has the feature but blocks its service.
}
const OTHER_PROBLEM = 'That didn’t work. Please type.'

/**
 * Turns speech into a question. The browser does the listening, often with a service of its maker;
 * our server only ever gets the text.
 */
export function useVoice(onQuestion: (question: string) => void) {
  const [listening, setListening] = useState(false)
  /** The words so far. They can still change while the fan speaks. */
  const [heard, setHeard] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  /** Ends the current listening. Null when we are not listening. */
  const session = useRef<{ stop: () => void; cancel: () => void } | null>(null)

  // Leaving the page or switching to another browser tab turns the microphone off.
  useEffect(() => {
    const cancel = () => session.current?.cancel()
    const onVisibility = () => document.hidden && cancel()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      cancel()
    }
  }, [])

  function start() {
    if (!BrowserRecognition || session.current) return
    const recognition = new BrowserRecognition()
    recognition.lang = 'en-IN'
    recognition.interimResults = true
    let words = ''
    let timer: ReturnType<typeof setTimeout>

    /** Every way out comes through here, and only the first one counts. */
    function finish(result: { question?: string; problem?: string }) {
      if (session.current !== current) return
      session.current = null
      clearTimeout(timer)
      recognition.abort()
      setListening(false)
      setHeard('')
      setProblem(result.problem ?? null)
      if (result.question) onQuestion(result.question)
    }
    const send = () => finish(words ? { question: words } : { problem: NOTHING_HEARD })
    function sendAfter(ms: number) {
      clearTimeout(timer)
      timer = setTimeout(send, ms)
    }

    const current = {
      /** The fan is done: send what was heard. Without a word, just stop. */
      stop() {
        if (!words) return finish({})
        recognition.stop() // The browser may still correct the last words.
        sendAfter(AFTER_STOP_MS)
      },
      cancel: () => finish({}),
    }

    recognition.onstart = () => sendAfter(FOR_FIRST_WORD_MS)
    recognition.onresult = ({ results }) => {
      if (session.current !== current) return
      const text = Array.from(results, (result) => result[0].transcript).join('').trim()
      words = (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, ASK_MAX_LENGTH)
      setHeard(words)
      if (words && results[results.length - 1].isFinal) send()
      else sendAfter(words ? FOR_NEXT_WORD_MS : FOR_FIRST_WORD_MS)
    }
    recognition.onerror = ({ error }) => finish({ problem: PROBLEMS[error] ?? OTHER_PROBLEM })
    recognition.onend = send

    session.current = current
    setListening(true)
    setProblem(null)
    sendAfter(FOR_PERMISSION_MS)
    try {
      recognition.start()
    } catch {
      finish({ problem: OTHER_PROBLEM })
    }
  }

  return {
    listening,
    heard,
    problem,
    start,
    stop: () => session.current?.stop(),
    /** Stops without asking anything, and forgets an old problem. */
    cancel() {
      session.current?.cancel()
      setProblem(null)
    },
  }
}
