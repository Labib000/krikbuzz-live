interface TeamInfo {
  /** For places where the full name doesn't fit. */
  short: string
  logo?: string
  /** Behind a player's initials, when we have no photo. White text must be readable on it. */
  colour: string
}

const TEAMS: Record<string, TeamInfo> = {
  'Mumbai Indians': { short: 'MI', logo: '/images/teams/mi.svg', colour: '#00508f' },
  'Kolkata Knight Riders': { short: 'KKR', logo: '/images/teams/kkr.svg', colour: '#4b2e83' },
}

/** A team we don't know still works: it shows its full name and no logo. */
export function teamInfo(name: string): TeamInfo {
  return TEAMS[name] ?? { short: name, colour: '#444c5e' }
}
