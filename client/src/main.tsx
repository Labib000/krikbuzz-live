import { LazyMotion, MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/** Loaded after the page appears: the match matters more than its animations. */
const loadAnimations = () => import('./motion-features').then((file) => file.default)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* "strict" makes us use the small `m` components. "user" follows the device's reduce-motion setting. */}
    <LazyMotion features={loadAnimations} strict>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
)

// Lets the site open without internet: see sw.js. Not in dev, where it would keep showing old code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // After loading, so storing the files doesn't slow down the first visit.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => console.warn('The site won’t open offline', error))
  })
}
