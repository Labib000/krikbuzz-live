/** Recharts writes its own grey into every number, so a class can't change it. */
export const AXIS_TEXT = { fill: 'var(--muted-foreground)' }

/** The steps people like to read: 1, 2, 3, 5, and the same with zeros behind them. */
const STEPS = [1, 2, 3, 5]
/** The graphs have five lines, so four steps. */
export const LINES = 5

/** The top of a graph, a bit above the highest value, so the lines get round numbers such as 0, 10, 20, 30, 40. */
export function axisTop(highest: number, atLeast: number) {
  const wanted = Math.max(highest, atLeast) / (LINES - 1)
  for (let zeros = 1; ; zeros *= 10) {
    const step = STEPS.find((n) => n * zeros >= wanted)
    if (step) return step * zeros * (LINES - 1)
  }
}
