import { type AuthResponse, AVATARS, DEMO_FAN } from '@krikbuzz/shared'
import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, Lock, Mail, UserRound } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/context'
import { AuthField } from '@/components/AuthField'
import { AvatarPicker } from '@/components/AvatarPicker'
import { Benefits } from '@/components/Benefits'
import { Button } from '@/components/ui/button'
import { login, RequestError, signup } from '@/lib/api'
import { cn } from '@/lib/utils'

type Mode = 'login' | 'signup'
const MIN_PASSWORD = 6

/** The login and signup pages: a photo of a batter, and a card with the form. */
export function AuthPage({ mode }: { mode: Mode }) {
  const { user } = useAuth()
  // Kept here and not in the form, so it survives switching between the two pages.
  const [email, setEmail] = useState('')

  // Someone who is logged in has nothing to do here. This also moves a fan on after a successful login.
  if (user) return <Navigate to="/" replace />

  return (
    // Fills the screen below the header. One night scene in both themes, with the form as a card on it.
    <main id="main" className="relative isolate flex min-h-[calc(100svh-var(--header-height))] flex-col">
      <title>{`${mode === 'signup' ? 'Sign up' : 'Log in'} | Krikbuzz Live`}</title>
      <Backdrop />
      {/* On desktop as wide as the header, so the card ends exactly below the header's last button. */}
      <div className="flex flex-1 flex-col lg:mx-auto lg:grid lg:w-full lg:max-w-[90rem] lg:grid-cols-[1fr_24rem] lg:gap-8 lg:px-4 xl:grid-cols-[1fr_28rem] xl:gap-16">
        <Intro />
        <div className="px-4 pb-6 md:max-lg:pb-12 lg:self-center lg:px-0 lg:py-8">
          <div className="mx-auto w-full max-w-md animate-in rounded-2xl border bg-card p-4 shadow-2xl duration-500 fade-in slide-in-from-bottom-4 md:p-6 xl:p-8">
            <ModeSwitch mode={mode} />
            {/* The key makes React start with a fresh form when the mode changes. */}
            <AuthForm key={mode} mode={mode} email={email} setEmail={setEmail} />
          </div>
        </div>
      </div>
    </main>
  )
}

/** Behind everything: the night colour, and on desktop also a very blurred copy of the photo, so the sides aren't flat. */
function Backdrop() {
  return (
    <div className="dark absolute inset-0 -z-20 overflow-hidden bg-background">
      {/* lazy: a hidden picture is then never downloaded. */}
      <img src="/images/batter-900.webp" alt="" loading="lazy" className="size-full scale-125 object-cover opacity-45 blur-3xl max-lg:hidden" />
      <div className="auth-shade absolute inset-0 max-lg:hidden" />
    </div>
  )
}

/**
 * The photo and the words on it. Always a night scene, so it has the dark colours in both themes.
 * Phones and tablets: above the card. It grows (flex-1), so a high screen gets a bigger photo and never an empty area.
 * Desktop: the left column. The photo is centred behind the words and as wide as the screen is high, so the ball
 * always stays above the headline. Its sides fade out (mask) into the backdrop.
 */
function Intro() {
  return (
    <div className="dark relative flex min-h-28 flex-1 flex-col justify-end text-center text-foreground tall:min-h-48 max-lg:[@media(max-height:30rem)]:min-h-6">
      <div className="absolute inset-y-0 left-1/2 -z-10 w-full -translate-x-1/2 overflow-hidden lg:w-[min(125%,100svh)] lg:mask-x-from-65%">
        <img
          src="/images/batter-900.webp"
          srcSet="/images/batter-900.webp 900w, /images/batter-1600.webp 1600w"
          sizes="(min-width: 64rem) 100vh, 100vw"
          alt=""
          fetchPriority="high"
          className="size-full animate-in object-cover object-[50%_15%] duration-[2000ms] ease-out zoom-in-105"
        />
        <div className="auth-shade absolute inset-0" />
      </div>
      <div className="px-4 pb-5 max-lg:[@media(max-height:30rem)]:hidden md:max-lg:pb-8 lg:px-0 lg:pb-10">
        <p className="stadium-text animate-in font-display text-3xl leading-tight font-bold italic duration-500 fade-in slide-in-from-bottom-2 tall:text-4xl md:tall:text-5xl xl:tall:text-6xl">
          Call every <span className="text-primary">over.</span>
        </p>
        <p className="stadium-text mt-1 hidden text-sm tall:block md:text-base lg:tall:hidden">Predict the runs and beat other fans.</p>
        <Benefits
          centred
          className="mt-8 hidden lg:grid"
          itemClassName="stadium-text animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-500"
        />
      </div>
    </div>
  )
}

/** Looks like tabs, but these are links: each page has its own address. */
function ModeSwitch({ mode }: { mode: Mode }) {
  const option = (to: Mode, label: string) => (
    <Link
      to={`/${to}`}
      // Back should leave these pages, not walk through every switch.
      replace
      aria-current={mode === to ? 'page' : undefined}
      className={cn(
        'z-10 flex h-11 items-center justify-center rounded-md font-display text-sm font-semibold transition-colors',
        mode === to ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {label}
    </Link>
  )
  return (
    <nav aria-label="Log in or sign up" className="relative grid grid-cols-2 rounded-lg bg-muted p-1">
      {/* The light plate behind the chosen one. It slides across. */}
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md border bg-card shadow-sm transition-transform dark:border-input/60 dark:bg-input/35 duration-300 ease-out',
          mode === 'signup' && 'translate-x-full',
        )}
      />
      {option('login', 'Log in')}
      {option('signup', 'Sign up')}
    </nav>
  )
}

type Problems = Partial<Record<'name' | 'email' | 'password', ReactNode>>

/** What is wrong with a field, in our own words. The server checks everything again. */
function problemWith(input: HTMLInputElement, isSignup: boolean): string | undefined {
  const value = input.name === 'password' ? input.value : input.value.trim()
  if (input.name === 'name' && !value) return 'Enter your name'
  if (input.name === 'email') {
    if (!value) return 'Enter your email'
    if (input.validity.typeMismatch) return 'Enter a valid email address'
  }
  if (input.name === 'password') {
    if (!value) return 'Enter your password'
    if (isSignup && value.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`
  }
}

interface FormProps {
  mode: Mode
  email: string
  setEmail: (email: string) => void
}

function AuthForm({ mode, email, setEmail }: FormProps) {
  const { setSession } = useAuth()
  /** True after "Log in instead": the email is filled in, so continue with the password. */
  const startAtPassword = useLocation().state === 'start-at-password'
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  /** Which button is waiting for the server. */
  const [sending, setSending] = useState<'form' | 'demo' | null>(null)
  /** Shown under their field. */
  const [problems, setProblems] = useState<Problems>({})
  /** Everything that isn't about one field. */
  const [error, setError] = useState<string | null>(null)
  const isSignup = mode === 'signup'

  /** Checks a field when the fan leaves it. An empty one can wait until they press the button. */
  function onBlur(event: React.FocusEvent<HTMLInputElement>) {
    const { name, value } = event.currentTarget
    const problem = problemWith(event.currentTarget, isSignup)
    // Only adds messages. One from the server must stay, or its link would vanish while it is being clicked.
    if (value && problem) setProblems((old) => ({ ...old, [name]: problem }))
  }

  /** While they correct it, the message goes away. */
  const clearProblem = (field: keyof Problems) => setProblems((old) => ({ ...old, [field]: undefined }))

  function enter(session: AuthResponse) {
    setSession(session)
    toast.success(`Welcome${isSignup ? '' : ' back'}, ${session.user.name}`)
  }

  async function enterAsDemoFan() {
    if (sending) return
    setProblems({})
    setError(null)
    setSending('demo')
    try {
      enter(await login({ email: DEMO_FAN.email, password: DEMO_FAN.password }))
    } catch (err) {
      setSending(null)
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const formElement = event.currentTarget
    const inputs = [...formElement.querySelectorAll<HTMLInputElement>('input[name=name], input[name=email], input[name=password]')]
    const focus = (field: string) => inputs.find((input) => input.name === field)?.focus()

    const found = inputs.map((input) => [input.name, problemWith(input, isSignup)] as const).filter(([, problem]) => problem)
    setProblems(Object.fromEntries(found))
    setError(null)
    if (found[0]) return focus(found[0][0])

    // Read from the fields and not from our state: some password managers fill them in without telling React.
    const form = new FormData(formElement)
    const credentials = { email: String(form.get('email')), password: String(form.get('password')) }
    const avatar = AVATARS.find((name) => name === form.get('avatar')) ?? null
    setSending('form')
    try {
      const session = isSignup
        ? await signup({ ...credentials, name: String(form.get('name')), avatar })
        : await login(credentials)
      enter(session)
    } catch (err) {
      setSending(null)
      const status = err instanceof RequestError ? err.status : 0
      const message = err instanceof Error ? err.message : 'Something went wrong'
      // The server names the field in a 400, for example "email: Enter a valid email address".
      const [, field, text] = message.match(/^(name|email|password): (.+)$/) ?? []
      if (status === 409) {
        setProblems({
          email: (
            <>
              {message}.{' '}
              <Link to="/login" replace state="start-at-password" className="underline underline-offset-4">
                Log in instead
              </Link>
            </>
          ),
        })
        focus('email')
      } else if (field) {
        setProblems({ [field]: text })
        focus(field)
      } else {
        setError(message)
        if (status === 401) focus('password')
      }
    }
  }

  return (
    // noValidate: we show our own messages instead of the browser's pop-ups.
    <form onSubmit={onSubmit} noValidate className="mt-5 grid animate-in gap-4 duration-300 fade-in">
      <div className="text-center">
        <h1 className="font-display text-2xl leading-tight font-semibold">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isSignup ? 'Free, and it takes less than a minute.' : 'Log in to predict and chat.'}
        </p>
      </div>
      {isSignup && (
        <AuthField
          name="name"
          label="Name"
          labelNote="shown to other fans"
          icon={UserRound}
          autoComplete="nickname"
          maxLength={50}
          required
          problem={problems.name}
          onBlur={onBlur}
          onChange={() => clearProblem('name')}
        />
      )}
      <AuthField
        name="email"
        label="Email"
        icon={Mail}
        type="email"
        autoComplete="email"
        required
        value={email}
        problem={problems.email}
        onBlur={onBlur}
        onChange={(event) => {
          setEmail(event.target.value)
          clearProblem('email')
        }}
      />
      <AuthField
        name="password"
        label="Password"
        icon={Lock}
        type={showPassword ? 'text' : 'password'}
        autoComplete={isSignup ? 'new-password' : 'current-password'}
        maxLength={128}
        required
        autoFocus={startAtPassword}
        // While it is shown it is a normal text field, which phones would "correct".
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="pr-12"
        value={password}
        problem={problems.password}
        hint={isSignup && <PasswordHint done={password.length >= MIN_PASSWORD} />}
        onBlur={onBlur}
        onChange={(event) => {
          setPassword(event.target.value)
          clearProblem('password')
        }}
      >
        {/* type="button", or a click would submit the form. */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          onClick={() => setShowPassword(!showPassword)}
          className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground"
        >
          {showPassword ? <EyeOff /> : <Eye />}
        </Button>
      </AuthField>
      {isSignup && <AvatarPicker />}
      {/* role="alert": screen readers read the error aloud as soon as it appears. */}
      <div role="alert" className="empty:hidden">
        {error && (
          <p className="flex animate-shake gap-2 rounded-md border border-wicket/40 bg-wicket/10 px-3 py-2.5 text-sm font-medium text-destructive-foreground">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
      </div>
      <Button
        type="submit"
        size="lg"
        // Not `disabled`: that would throw the keyboard focus off the button while we wait.
        aria-disabled={sending !== null}
        // Keeps the focus in the field. Leaving it could show a message that moves the button away from under the mouse.
        onMouseDown={(event) => event.preventDefault()}
        className="w-full aria-disabled:opacity-70"
      >
        {sending === 'form' && <LoaderCircle aria-hidden="true" className="animate-spin" />}
        {sending === 'form' ? 'One moment…' : isSignup ? 'Create account' : 'Log in'}
      </Button>
      {!isSignup && (
        <div className="grid gap-2 border-t pt-4 text-center">
          <Button
            type="button"
            variant="outline"
            size="lg"
            aria-disabled={sending !== null}
            aria-describedby="demo-note"
            onMouseDown={(event) => event.preventDefault()}
            onClick={enterAsDemoFan}
            className="w-full aria-disabled:opacity-70"
          >
            {sending === 'demo' && <LoaderCircle aria-hidden="true" className="animate-spin" />}
            {sending === 'demo' ? 'One moment…' : 'Try the demo fan'}
          </Button>
          <p id="demo-note" className="text-xs text-balance text-muted-foreground">
            Everyone shares this account, so someone may already have predicted the next over.
          </p>
        </div>
      )}
    </form>
  )
}

/** The rule for a password. It gets a tick as soon as it is met. */
function PasswordHint({ done }: { done: boolean }) {
  return (
    <span className={cn('flex items-center gap-1.5 transition-colors', done && 'text-primary')}>
      <Check aria-hidden="true" className={cn('size-4 transition-opacity', !done && 'opacity-30')} />
      At least {MIN_PASSWORD} characters
    </span>
  )
}
