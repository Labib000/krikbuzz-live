import { useEffect, useState } from 'react'

export default function App() {
  const [health, setHealth] = useState<'loading' | 'ok' | 'down'>('loading')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((b: { status?: string }) => setHealth(b.status === 'ok' ? 'ok' : 'down'))
      .catch(() => setHealth('down'))
  }, [])

  return (
    <main>
      <h1>Krikbuzz Live</h1>
      <p>API: {health}</p>
    </main>
  )
}
