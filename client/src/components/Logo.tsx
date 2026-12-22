/** The name with a cricket ball. The ball is the same drawing as public/favicon.svg. */
export function Logo() {
  return (
    <span className="flex items-center gap-2 font-display text-xl font-bold tracking-wide whitespace-nowrap uppercase">
      <img src="/favicon.svg" alt="" width="26" height="26" />
      <span>
        Krikbuzz <span className="text-primary">Live</span>
      </span>
    </span>
  )
}
