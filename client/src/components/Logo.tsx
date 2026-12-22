/**
 * Our logo: a cricket ball sending out a signal, and our name.
 * The ball is the favicon, so there is only one drawing of it.
 * Three sizes: phones narrower than 360px, other phones, and tablets and up.
 */
export function Logo() {
  return (
    <span className="flex items-center font-display text-lg leading-none font-bold tracking-[-0.02em] text-primary italic min-[22.5rem]:text-xl md:text-2xl dark:text-foreground">
      {/* The waves reach outside the 64 x 64 box, so the ball itself is what lines up with the name. */}
      <svg viewBox="0 0 64 64" aria-hidden="true" className="mr-2.5 size-6 overflow-visible min-[22.5rem]:mr-3 min-[22.5rem]:size-7 md:mr-3.5 md:size-8">
        <image href="/favicon.svg" width="64" height="64" />
        {/* Two quarter circles around the centre of the ball. */}
        <path
          d="M45.3-9A43 43 0 0 1 73 18.7M48.7-19.4A54 54 0 0 1 83.4 15.3"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-primary"
        />
      </svg>
      Krikbuzz
      <span className="ml-1.5 rounded-[0.25rem] bg-[#c4121a] px-1.5 py-1 text-[0.625rem] leading-none tracking-wide text-white not-italic md:ml-2 md:text-[0.6875rem]">
        LIVE
      </span>
    </span>
  )
}
