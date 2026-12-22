import { TEAM_NAMES } from '@krikbuzz/shared';

// Real IPL 2027 squads, in batting order. The last five are the bowlers.
// Only the names are real: every result comes from our simulator.
export const TEAMS = {
  A: {
    name: TEAM_NAMES[0],
    players: [
      'Rohit Sharma',
      'Quinton de Kock',
      'Suryakumar Yadav',
      'Tilak Varma',
      'Naman Dhir',
      'Will Jacks',
      'Mitchell Santner',
      'Shardul Thakur',
      'Arshdeep Singh',
      'Jasprit Bumrah',
      'Matheesha Pathirana',
    ],
  },
  B: {
    name: TEAM_NAMES[1],
    players: [
      'Finn Allen',
      'Angkrish Raghuvanshi',
      'Cameron Green',
      'Manish Pandey',
      'Rinku Singh',
      'Ben Stokes',
      'Sunil Narine',
      'Anukul Roy',
      'Harshit Rana',
      'Vaibhav Arora',
      'Varun Chakaravarthy',
    ],
  },
} as const;

/** Team A bats in odd innings, team B in even ones. */
export function teamsFor(innings: number) {
  return innings % 2 === 1
    ? { batting: TEAMS.A, bowling: TEAMS.B }
    : { batting: TEAMS.B, bowling: TEAMS.A };
}

/** The name used in commentary: "Quinton de Kock" becomes "de Kock". */
export function shortName(player: string) {
  const [first, ...rest] = player.split(' ');
  const surname = rest.join(' ');
  // Each team has a Singh, and "Singh to Singh" would help nobody. Fans call both by their first name.
  return surname === 'Singh' ? first! : surname;
}
