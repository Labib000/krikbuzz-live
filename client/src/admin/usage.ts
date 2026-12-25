/** From here on the bar warns that the limit is close. */
const NEARLY_USED = 0.8

export function usage(used: number, limit: number) {
  const share = limit === 0 ? 1 : Math.min(1, used / limit)
  return { share, isUsedUp: share === 1, isNearly: share < 1 && share >= NEARLY_USED }
}
