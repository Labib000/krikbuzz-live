import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/** A new page opens at its top. Without this it would keep the scroll position of the page before it. */
export function useScrollToTop() {
  const { key } = useLocation() // Different after every click on a link, even to the same page.
  const type = useNavigationType()
  useEffect(() => {
    // POP is the browser's Back or Forward button. The browser decides where those land.
    if (type !== 'POP') window.scrollTo(0, 0)
  }, [key, type])
}
