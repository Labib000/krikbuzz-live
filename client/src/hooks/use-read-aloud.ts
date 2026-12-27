import { useEffect, useRef, useState } from 'react'

const canRead = 'speechSynthesis' in window

/** Reads answers aloud with the browser's own voice, one at a time. */
export function useReadAloud() {
  /** The answer you hear now. Set when the voice really starts: an iPhone may refuse until the fan taps "Listen". */
  const [readingId, setReadingId] = useState<number | null>(null)
  const current = useRef<SpeechSynthesisUtterance | null>(null)

  function stop() {
    current.current = null
    setReadingId(null)
    if (canRead) window.speechSynthesis.cancel()
  }

  function read(id: number, text: string) {
    stop()
    if (!canRead) return
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = 'en-IN'
    speech.onstart = () => current.current === speech && setReadingId(id)
    // A stopped speech also "ends", maybe after the next one has started. Then it must not change anything.
    speech.onend = speech.onerror = () => {
      if (current.current !== speech) return
      current.current = null
      setReadingId(null)
    }
    current.current = speech
    window.speechSynthesis.speak(speech)
  }

  // Silent when the fan leaves the page or switches to another browser tab.
  useEffect(() => {
    const onVisibility = () => document.hidden && stop()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (canRead) window.speechSynthesis.cancel()
    }
  }, [])

  return { canRead, readingId, read, stop }
}
