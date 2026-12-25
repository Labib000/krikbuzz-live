const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/**
 * A number whose digits roll to their new value, like an old scoreboard.
 * Each digit is a strip of 0 to 9 behind a one-digit window; moving the strip shows another digit.
 * In Poppins a 1 is much narrower than a 4, so each window is as wide as the digit it shows now.
 * It is a CSS transition, so index.css already makes it instant for people who ask for less motion.
 */
export function RollingNumber({ value, grouped = false }: { value: number; /** 1,284 and not 1284 */ grouped?: boolean }) {
  const text = grouped ? value.toLocaleString() : String(value)
  const digits = [...text].map((character) => (/[0-9]/.test(character) ? Number(character) : character))
  return (
    <span className="leading-none">
      {/* Screen readers get the plain number, not the strips. */}
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex">
        {digits.map((digit, index) =>
          typeof digit === 'string' ? (
            <span key={digits.length - index}>{digit}</span>
          ) : (
          // Counting from the right keeps the units digit the same element when 99 becomes 100.
          <span key={digits.length - index} className="relative overflow-hidden">
            {/* An invisible copy of the digit: the strip takes up no space itself, so this sets the size of the window. */}
            <span data-digit={digit} className="invisible before:content-[attr(data-digit)]" />
            <span
              className="absolute inset-x-0 top-0 flex flex-col items-center transition-transform duration-250 ease-out"
              style={{ transform: `translateY(-${digit * 10}%)` }}
            >
              {/* Drawn with CSS, so finding or copying text on the page doesn't pick up all ten digits. */}
              {DIGITS.map((n) => (
                <span key={n} data-digit={n} className="before:content-[attr(data-digit)]" />
              ))}
            </span>
          </span>
          ),
        )}
      </span>
    </span>
  )
}
