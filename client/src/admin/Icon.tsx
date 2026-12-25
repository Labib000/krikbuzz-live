import { config, type IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { cn } from '@/lib/utils'

// Font Awesome would add its own styles to the page. We set the size with Tailwind instead.
config.autoAddCss = false

/** A Font Awesome icon. Screen readers skip it, so the button or link around it always needs a text. */
export function Icon({ icon, className }: { icon: IconDefinition; className?: string }) {
  return <FontAwesomeIcon icon={icon} className={cn('size-4 shrink-0', className)} />
}
